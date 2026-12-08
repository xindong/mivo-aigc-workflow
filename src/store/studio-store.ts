import {
  DEFAULT_MIVO_ORIGIN,
  type MivoAuthGrant,
  ensureValidMivoApiKey,
  revokeMivoGrant,
  startMivoOneClickLogin,
} from "@/lib/mivo-auth";
import { CAPABILITY_PRESETS, WORKFLOW_PRESETS } from "@/lib/mock-catalog";
import { applyPinAllWorkflowNodes, applyToggleWorkflowNodePin } from "@/lib/real-engine";
import {
  isLlmConfigured,
  isMivoConfigured,
  loadStudioSettings,
  saveStudioSettings,
} from "@/lib/settings-storage";
import { type StudioBridge, createStudioBridge } from "@/lib/studio-bridge";
import { studioLog } from "@/lib/studio-logger";
import type {
  AttachedAsset,
  AutoWorkflowConfig,
  AutoWorkflowExecutionMode,
  FilledSlotAsset,
  LlmConnectionConfig,
  MivoConnectionConfig,
  PromptMode,
  SingleStepPinState,
  StudioTask,
  TargetSelection,
  ViewPhase,
  WorkflowAssetSlot,
  WorkflowPreset,
  WorkflowRunContext,
} from "@/lib/studio-types";
import { extractRefsFromUnknown, parseRef } from "@miragari/aigc-workflow";
import { create } from "zustand";

const bridge: StudioBridge = createStudioBridge();
const taskControllers = new Map<string, AbortController>();
let activeMivoAuthCancel: (() => void) | null = null;

export function getActiveWorkflow(target: TargetSelection): WorkflowPreset | undefined {
  if (target.type !== "workflow") return undefined;
  return WORKFLOW_PRESETS.find((w) => w.id === target.id);
}

export function getPromptMode(target: TargetSelection): PromptMode {
  const wf = getActiveWorkflow(target);
  return wf?.promptMode ?? "required";
}

export function getMissingRequiredSlots(
  target: TargetSelection,
  slotValues: Record<string, FilledSlotAsset>,
): WorkflowAssetSlot[] {
  const wf = getActiveWorkflow(target);
  if (!wf?.inputSlots) return [];
  return wf.inputSlots.filter((slot) => slot.required && !slotValues[slot.key]);
}

export interface SubmitValidation {
  canSubmit: boolean;
  reason?: string;
}

/**
 * 统一提交前校验（单源真值）：
 * 同时校验 promptMode、WorkflowSpec.slots 必填项，以及节点中所有非可选（不带 ?）的 {{start.slots.*}} 引用，
 * 确保任意缺参情况在点击提交前即禁用按钮并给出明确提示，不再运行时才报「插槽未提供值」。
 */
export function getSubmitValidation(input: {
  target: TargetSelection;
  prompt: string;
  slotValues: Record<string, FilledSlotAsset>;
  quickParams: Record<string, string>;
}): SubmitValidation {
  const { target, prompt, slotValues, quickParams } = input;
  const trimmedPrompt = prompt.trim();
  const wf = getActiveWorkflow(target);
  const promptMode = getPromptMode(target);

  if (!wf) {
    if (!trimmedPrompt) return { canSubmit: false, reason: "请输入创作描述" };
    return { canSubmit: true };
  }

  const hardReferencedSlots = new Set<string>();
  for (const raw of extractRefsFromUnknown(wf.spec.nodes)) {
    const parsed = parseRef(raw);
    if (parsed && parsed.nodeId === "start" && parsed.kind === "slots" && !parsed.optional) {
      hardReferencedSlots.add(parsed.key);
    }
  }

  for (const slot of wf.inputSlots ?? []) {
    const specSlot = wf.spec.slots.find((s) => s.name === slot.key);
    const mustProvide = Boolean(
      slot.required || specSlot?.required || hardReferencedSlots.has(slot.key),
    );
    if (mustProvide && !slotValues[slot.key]) {
      return { canSubmit: false, reason: `请放入${slot.label}` };
    }
  }

  for (const specSlot of wf.spec.slots) {
    if (specSlot.kind === "image" || specSlot.kind === "video" || specSlot.kind === "audio") {
      if (
        (specSlot.required || hardReferencedSlots.has(specSlot.name)) &&
        !slotValues[specSlot.name]
      ) {
        return { canSubmit: false, reason: `请放入${specSlot.label ?? specSlot.name}` };
      }
      continue;
    }
    const isPromptSlot = specSlot.name === "prompt";
    const mustProvide = Boolean(
      specSlot.required ||
        hardReferencedSlots.has(specSlot.name) ||
        (isPromptSlot && promptMode === "required"),
    );
    if (!mustProvide) continue;

    const fallbackDefault =
      specSlot.default !== undefined && specSlot.default !== null ? String(specSlot.default) : "";
    const rawVal = isPromptSlot
      ? trimmedPrompt
      : (quickParams[specSlot.name] ?? fallbackDefault).trim();
    if (!rawVal) {
      return {
        canSubmit: false,
        reason: isPromptSlot
          ? `请填写${specSlot.label ?? "创作描述"}`
          : `请提供${specSlot.label ?? specSlot.name}`,
      };
    }
  }

  if (promptMode === "required" && !trimmedPrompt) {
    return { canSubmit: false, reason: "请输入创作描述" };
  }

  return { canSubmit: true };
}

function defaultParamsFor(target: TargetSelection): Record<string, string> {
  if (target.type === "capability") {
    const cap = CAPABILITY_PRESETS.find((c) => c.id === target.id);
    if (!cap) return {};
    const out: Record<string, string> = {};
    for (const p of cap.quickParams) out[p.key] = p.defaultValue;
    return out;
  }
  if (target.type === "workflow") {
    const wf = WORKFLOW_PRESETS.find((w) => w.id === target.id);
    if (!wf?.inputOptions) return {};
    const out: Record<string, string> = {};
    for (const opt of wf.inputOptions) out[opt.key] = opt.defaultValue;
    return out;
  }
  return {};
}

function defaultSlotsFor(
  target: TargetSelection,
  includePresets: boolean,
): Record<string, FilledSlotAsset> {
  if (!includePresets) return {};
  const wf = getActiveWorkflow(target);
  if (!wf?.inputSlots) return {};
  const out: Record<string, FilledSlotAsset> = {};
  for (const slot of wf.inputSlots) {
    if (!slot.defaultPresetId) continue;
    const preset = slot.presets.find((p) => p.id === slot.defaultPresetId);
    if (!preset) continue;
    out[slot.key] = {
      slotKey: slot.key,
      slotLabel: slot.label,
      mediaKind: slot.mediaKind,
      name: preset.label,
      url: preset.url,
      source: "preset",
      presetId: preset.id,
      meta: preset.meta,
    };
  }
  return out;
}

export type MivoPickerRequest =
  | { mode: "slot"; slotKey: string; slotLabel: string; mediaKind: "image" | "audio" }
  | { mode: "attachment"; mediaKind: "image" };

export function getTargetLabel(target: TargetSelection): string {
  if (target.type === "auto") return "智能路由";
  if (target.type === "workflow") {
    return WORKFLOW_PRESETS.find((w) => w.id === target.id)?.name ?? "工作流";
  }
  return CAPABILITY_PRESETS.find((c) => c.id === target.id)?.name ?? "原子能力";
}

export function selectActiveTask(
  state: Pick<StudioState, "tasks" | "activeTaskId">,
): StudioTask | undefined {
  return state.tasks.find((t) => t.id === state.activeTaskId) ?? state.tasks[0];
}

function buildDisplayTitle(
  prompt: string,
  target: TargetSelection,
  params: Record<string, string>,
  slotAssets: FilledSlotAsset[],
): string {
  if (prompt.trim()) return prompt.trim();
  const label = getTargetLabel(target);
  const parts: string[] = [];
  if (slotAssets.length > 0) {
    parts.push(slotAssets.map((s) => s.name).join(" + "));
  }
  const paramVals = Object.values(params).filter(Boolean).slice(0, 2);
  if (paramVals.length > 0) {
    parts.push(paramVals.join(" · "));
  }
  return parts.length > 0 ? `${label} · ${parts.join(" / ")}` : label;
}

interface StudioState {
  phase: ViewPhase;
  demoMode: boolean;
  autoWorkflow: AutoWorkflowConfig;
  mivoConfig: MivoConnectionConfig;
  mivoAuthState: "idle" | "connecting" | "error";
  mivoAuthError: string | null;
  llmConfig: LlmConnectionConfig;
  keysOpen: boolean;
  logsOpen: boolean;
  mivoPickerRequest: MivoPickerRequest | null;
  dagExpanded: boolean;
  mobilePane: "tasks" | "theater";

  prompt: string;
  target: TargetSelection;
  quickParams: Record<string, string>;
  slotValues: Record<string, FilledSlotAsset>;
  attachments: AttachedAsset[];

  tasks: StudioTask[];
  activeTaskId: string | null;
  lightboxId: string | null;

  setDemoMode: (v: boolean) => void;
  setAutoWorkflowEnabled: (enabled: boolean) => void;
  setAutoWorkflowMode: (mode: AutoWorkflowExecutionMode) => void;
  updateMivoConfig: (patch: Partial<MivoConnectionConfig>) => void;
  applyMivoGrant: (grant: MivoAuthGrant) => void;
  connectMivo: () => Promise<void>;
  cancelMivoConnect: () => void;
  renewMivoCredential: () => Promise<void>;
  disconnectMivo: () => Promise<void>;
  updateLlmConfig: (patch: Partial<LlmConnectionConfig>) => void;
  setKeysOpen: (v: boolean) => void;
  setLogsOpen: (v: boolean) => void;
  openMivoPicker: (req: MivoPickerRequest) => void;
  closeMivoPicker: () => void;
  setDagExpanded: (v: boolean) => void;
  setMobilePane: (pane: "tasks" | "theater") => void;
  setPrompt: (v: string) => void;
  setTarget: (target: TargetSelection) => void;
  setQuickParam: (key: string, value: string) => void;
  setSlotAsset: (slotKey: string, asset: FilledSlotAsset | null) => void;
  fillExampleSlots: () => void;
  addAttachment: (asset: AttachedAsset) => void;
  removeAttachment: (id: string) => void;

  selectTask: (taskId: string) => void;
  setInspectedNodeId: (nodeId: string | null) => void;
  setActiveArtifactId: (artifactId: string | null) => void;
  setLightboxId: (id: string | null) => void;
  toggleNodePin: (nodeId: string) => void;
  pinAllEligibleNodes: () => void;
  rerunActiveTaskWithPins: () => Promise<void>;

  submitPrompt: (override?: {
    prompt?: string;
    target?: TargetSelection;
    params?: Record<string, string>;
    slotAssets?: FilledSlotAsset[];
  }) => Promise<void>;
  confirmPlannedWorkflow: (taskId?: string) => Promise<void>;
  revisePlannedWorkflow: (instruction: string, taskId?: string) => Promise<void>;
  fallbackPlannedToSingle: (taskId?: string) => Promise<void>;
  triggerUnknownPreview: () => void;
  resolveUnknown: () => Promise<void>;
  cancelActiveTask: () => void;
  resetToHome: () => void;
}

const initialSettings = loadStudioSettings();

export const useStudioStore = create<StudioState>((set, get) => {
  const persistCurrentSettings = (
    next?: Partial<{
      demoMode: boolean;
      autoWorkflow: AutoWorkflowConfig;
      mivoConfig: MivoConnectionConfig;
      llmConfig: LlmConnectionConfig;
    }>,
  ) => {
    const s = get();
    saveStudioSettings({
      demoMode: next?.demoMode ?? s.demoMode,
      autoWorkflow: next?.autoWorkflow ?? s.autoWorkflow,
      mivo: next?.mivoConfig ?? s.mivoConfig,
      llm: next?.llmConfig ?? s.llmConfig,
    });
  };

  const patchTask = (taskId: string, updater: (task: StudioTask) => StudioTask) =>
    set((s) => ({
      tasks: s.tasks.map((t) => (t.id === taskId ? updater(t) : t)),
    }));

  const buildTaskCallbacks = (taskId: string, stripUnknownStep = false) => ({
    onRunId: (engineRunId: string) => patchTask(taskId, (t) => ({ ...t, engineRunId })),
    onPlanReady: (plannedWorkflow: NonNullable<StudioTask["plannedWorkflow"]>) =>
      patchTask(taskId, (t) => ({
        ...t,
        plannedWorkflow,
        targetLabel: "智能路由 · 自动工作流",
      })),
    onWorkflowContext: (ctx: WorkflowRunContext) =>
      patchTask(taskId, (t) => ({
        ...t,
        workflowSpec: ctx.spec,
        ...(ctx.slots !== undefined ? { resolvedSlots: ctx.slots } : {}),
        ...(ctx.snapshot !== undefined ? { runSnapshot: ctx.snapshot } : {}),
      })),
    onSingleStepCompiled: (singleStepPin: SingleStepPinState) =>
      patchTask(taskId, (t) => ({
        ...t,
        singleStepPin,
      })),
    onStatus: (liveStatus: StudioTask["liveStatus"], liveTitle: string) =>
      patchTask(taskId, (t) => ({
        ...t,
        liveStatus,
        liveTitle,
        finishedAt:
          liveStatus === "succeeded" ||
          liveStatus === "failed" ||
          liveStatus === "unknown" ||
          liveStatus === "awaiting_confirm"
            ? Date.now()
            : undefined,
      })),
    onDagInit: (
      dagName: string,
      dagNodes: StudioTask["dagNodes"],
      dagEdges: StudioTask["dagEdges"],
    ) => patchTask(taskId, (t) => ({ ...t, dagName, dagNodes, dagEdges })),
    onNodePatch: (nodeId: string, patch: Partial<StudioTask["dagNodes"][number]>) =>
      patchTask(taskId, (t) => ({
        ...t,
        dagNodes: t.dagNodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
      })),
    onStepUpsert: (step: StudioTask["steps"][number]) =>
      patchTask(taskId, (t) => {
        const base = stripUnknownStep ? t.steps.filter((st) => st.id !== "step-unknown") : t.steps;
        const mergeStep = (
          prev: StudioTask["steps"][number] | undefined,
          next: StudioTask["steps"][number],
        ): StudioTask["steps"][number] => {
          const prevEvents = prev?.events ?? [];
          const incomingEvents =
            next.events && next.events.length > 0
              ? next.events
              : next.detail
                ? [
                    {
                      ts: new Date().toLocaleTimeString("zh-CN", { hour12: false }),
                      stage:
                        next.status === "failed" || next.status === "unknown"
                          ? ("error" as const)
                          : next.status === "succeeded" || next.status === "cached"
                            ? ("output" as const)
                            : ("info" as const),
                      message: next.detail,
                      ...(next.latencyMs !== undefined ? { durationMs: next.latencyMs } : {}),
                    },
                  ]
                : [];

          const mergedEvents = [...prevEvents];
          for (const ev of incomingEvents) {
            const last = mergedEvents[mergedEvents.length - 1];
            if (last && last.stage === ev.stage && last.message === ev.message) continue;
            mergedEvents.push(ev);
          }
          // 保留最近 40 条子事件防止长轮询无限膨胀
          const trimmedEvents =
            mergedEvents.length > 40 ? mergedEvents.slice(mergedEvents.length - 40) : mergedEvents;

          const mergedInspect =
            prev?.inspect || next.inspect
              ? {
                  ...(prev?.inspect ?? {}),
                  ...(next.inspect ?? {}),
                }
              : undefined;

          return {
            ...(prev ?? {}),
            ...next,
            events: trimmedEvents,
            ...(mergedInspect ? { inspect: mergedInspect } : {}),
          };
        };

        const exists = base.some((st) => st.id === step.id);
        return {
          ...t,
          steps: exists
            ? base.map((st) => (st.id === step.id ? mergeStep(st, step) : st))
            : [...base, mergeStep(undefined, step)],
        };
      }),
    onArtifact: (art: StudioTask["outputs"][number]) =>
      patchTask(taskId, (t) => {
        const nextOutputs = [art, ...t.outputs];
        return {
          ...t,
          outputs: nextOutputs,
          activeArtifactId: t.inspectedNodeId ? t.activeArtifactId : art.id,
        };
      }),
    onTextOutput: (nodeId: string, output: StudioTask["nodeTextOutputs"][string]) =>
      patchTask(taskId, (t) => ({
        ...t,
        nodeTextOutputs: { ...t.nodeTextOutputs, [nodeId]: output },
      })),
  });

  return {
    phase: "home",
    demoMode: initialSettings.demoMode,
    autoWorkflow: initialSettings.autoWorkflow,
    mivoConfig: initialSettings.mivo,
    mivoAuthState: "idle",
    mivoAuthError: null,
    llmConfig: initialSettings.llm,
    keysOpen: false,
    logsOpen: false,
    mivoPickerRequest: null,
    dagExpanded: true,
    mobilePane: "theater",

    prompt: "",
    target: { type: "auto" },
    quickParams: {},
    slotValues: {},
    attachments: [],

    tasks: [],
    activeTaskId: null,
    lightboxId: null,

    setDemoMode: (v) => {
      const s = get();
      // 切到直连模式时自动清理沙箱预设假图，避免误用演示图扣费；切回沙箱时自动回填默认示例
      let nextSlots = s.slotValues;
      if (!v) {
        const cleaned: Record<string, FilledSlotAsset> = {};
        for (const [k, item] of Object.entries(s.slotValues)) {
          if (item.source !== "preset") cleaned[k] = item;
        }
        nextSlots = cleaned;
      } else if (Object.keys(s.slotValues).length === 0) {
        nextSlots = defaultSlotsFor(s.target, true);
      }
      set({ demoMode: v, slotValues: nextSlots });
      persistCurrentSettings({ demoMode: v });
    },

    setAutoWorkflowEnabled: (enabled) => {
      const next: AutoWorkflowConfig = { ...get().autoWorkflow, enabled };
      set({ autoWorkflow: next });
      persistCurrentSettings({ autoWorkflow: next });
    },

    setAutoWorkflowMode: (executionMode) => {
      const next: AutoWorkflowConfig = { ...get().autoWorkflow, executionMode };
      set({ autoWorkflow: next });
      persistCurrentSettings({ autoWorkflow: next });
    },

    updateMivoConfig: (patch) =>
      set((s) => {
        const nextMivo = { ...s.mivoConfig, ...patch };
        saveStudioSettings({
          demoMode: s.demoMode,
          autoWorkflow: s.autoWorkflow,
          mivo: nextMivo,
          llm: s.llmConfig,
        });
        return { mivoConfig: nextMivo };
      }),

    applyMivoGrant: (grant) =>
      set((s) => {
        const nextMivo: MivoConnectionConfig = {
          ...s.mivoConfig,
          origin: grant.origin,
          baseUrl: "",
          apiKey: grant.key.apiKey,
          ticket: grant.ticket,
          key: grant.key,
          signOutputUrls: true,
        };
        saveStudioSettings({
          demoMode: s.demoMode,
          autoWorkflow: s.autoWorkflow,
          mivo: nextMivo,
          llm: s.llmConfig,
        });
        return {
          mivoConfig: nextMivo,
          mivoAuthState: "idle",
          mivoAuthError: null,
        };
      }),

    connectMivo: async () => {
      if (get().mivoAuthState === "connecting") return;
      activeMivoAuthCancel?.();
      activeMivoAuthCancel = null;
      set({ mivoAuthState: "connecting", mivoAuthError: null });
      try {
        const handle = await startMivoOneClickLogin(
          get().mivoConfig.origin || DEFAULT_MIVO_ORIGIN,
          {
            onSuccess: (grant) => {
              activeMivoAuthCancel = null;
              get().applyMivoGrant(grant);
            },
            onError: (message) => {
              activeMivoAuthCancel = null;
              set({ mivoAuthState: "error", mivoAuthError: message });
            },
          },
        );
        activeMivoAuthCancel = handle.cancel;
      } catch (err) {
        activeMivoAuthCancel = null;
        set({
          mivoAuthState: "error",
          mivoAuthError: err instanceof Error ? err.message : String(err),
        });
      }
    },

    cancelMivoConnect: () => {
      activeMivoAuthCancel?.();
      activeMivoAuthCancel = null;
      set({ mivoAuthState: "idle", mivoAuthError: null });
    },

    renewMivoCredential: async () => {
      set({ mivoAuthError: null });
      try {
        await ensureValidMivoApiKey({
          getConfig: () => get().mivoConfig,
          persistGrant: (grant) => get().applyMivoGrant(grant),
          forceRenew: true,
        });
      } catch (err) {
        set({
          mivoAuthState: "error",
          mivoAuthError: err instanceof Error ? err.message : String(err),
        });
      }
    },

    disconnectMivo: async () => {
      activeMivoAuthCancel?.();
      activeMivoAuthCancel = null;
      const cur = get().mivoConfig;
      set((s) => {
        const nextMivo: MivoConnectionConfig = {
          origin: s.mivoConfig.origin || DEFAULT_MIVO_ORIGIN,
          baseUrl: "",
          apiKey: "",
          signOutputUrls: true,
        };
        saveStudioSettings({
          demoMode: s.demoMode,
          autoWorkflow: s.autoWorkflow,
          mivo: nextMivo,
          llm: s.llmConfig,
        });
        return {
          mivoConfig: nextMivo,
          mivoAuthState: "idle",
          mivoAuthError: null,
        };
      });
      await revokeMivoGrant(cur);
    },

    updateLlmConfig: (patch) =>
      set((s) => {
        const nextLlm = { ...s.llmConfig, ...patch };
        saveStudioSettings({
          demoMode: s.demoMode,
          autoWorkflow: s.autoWorkflow,
          mivo: s.mivoConfig,
          llm: nextLlm,
        });
        return { llmConfig: nextLlm };
      }),

    setKeysOpen: (v) => set({ keysOpen: v }),
    setLogsOpen: (v) => set({ logsOpen: v }),
    openMivoPicker: (req) => set({ mivoPickerRequest: req }),
    closeMivoPicker: () => set({ mivoPickerRequest: null }),
    setDagExpanded: (v) => set({ dagExpanded: v }),
    setMobilePane: (pane) => set({ mobilePane: pane }),
    setPrompt: (v) => set({ prompt: v }),

    setTarget: (target) =>
      set((s) => ({
        target,
        quickParams: defaultParamsFor(target),
        slotValues: defaultSlotsFor(target, s.demoMode),
      })),

    setQuickParam: (key, value) =>
      set((s) => ({ quickParams: { ...s.quickParams, [key]: value } })),

    setSlotAsset: (slotKey, asset) =>
      set((s) => {
        const next = { ...s.slotValues };
        if (asset) next[slotKey] = asset;
        else delete next[slotKey];
        return { slotValues: next };
      }),

    fillExampleSlots: () => {
      const wf = getActiveWorkflow(get().target);
      if (!wf?.inputSlots) return;
      const next: Record<string, FilledSlotAsset> = { ...get().slotValues };
      for (const slot of wf.inputSlots) {
        if (next[slot.key]) continue;
        const first = slot.presets.find((p) => p.id === slot.defaultPresetId) ?? slot.presets[0];
        if (!first) continue;
        next[slot.key] = {
          slotKey: slot.key,
          slotLabel: slot.label,
          mediaKind: slot.mediaKind,
          name: first.label,
          url: first.url,
          source: "preset",
          presetId: first.id,
          meta: first.meta,
        };
      }
      set({ slotValues: next });
    },

    addAttachment: (asset) => set((s) => ({ attachments: [...s.attachments, asset] })),
    removeAttachment: (id) =>
      set((s) => ({ attachments: s.attachments.filter((a) => a.id !== id) })),

    selectTask: (taskId) => set({ activeTaskId: taskId, mobilePane: "theater" }),

    setInspectedNodeId: (nodeId) => {
      const active = selectActiveTask(get());
      if (!active) return;
      patchTask(active.id, (t) => {
        const nextInspected = t.inspectedNodeId === nodeId ? null : nodeId;
        const scoped = nextInspected
          ? t.outputs.filter((o) => o.nodeId === nextInspected)
          : t.outputs;
        return {
          ...t,
          inspectedNodeId: nextInspected,
          activeArtifactId: scoped[0]?.id ?? null,
        };
      });
    },

    setActiveArtifactId: (artifactId) => {
      const active = selectActiveTask(get());
      if (!active) return;
      patchTask(active.id, (t) => ({ ...t, activeArtifactId: artifactId }));
    },

    setLightboxId: (id) => set({ lightboxId: id }),

    toggleNodePin: (nodeId) => {
      const state = get();
      const active = selectActiveTask(state);
      if (!active) return;

      const node = active.dagNodes.find((n) => n.id === nodeId);
      if (!node || node.kind !== "generate") return;

      // 1. 真实工作流任务（预置工作流或动态造流）：调用 @miragari/aigc-workflow 的 templatizePinnedNode / unpinNode
      if (active.workflowSpec) {
        try {
          const res = applyToggleWorkflowNodePin(active.workflowSpec, nodeId, active.runSnapshot);
          patchTask(active.id, (t) => ({
            ...t,
            workflowSpec: res.spec,
            dagNodes: t.dagNodes.map((n) =>
              n.id === nodeId
                ? {
                    ...n,
                    pinned: res.pinned,
                    pinnedAddress: res.pinned ? res.address : undefined,
                    pinnable: true,
                  }
                : n,
            ),
          }));
        } catch (err) {
          studioLog.warn("workflow", err instanceof Error ? err.message : String(err), {
            meta: { nodeId },
          });
        }
        return;
      }

      // 2. 真实单步任务（智能路由或单模型）：切换 router.replay 的 Pin 状态
      if (active.singleStepPin && nodeId === "gen_single") {
        const nextPinned = !active.singleStepPin.pinned;
        const addr = active.singleStepPin.address;
        studioLog.info(
          "router",
          nextPinned ? `单步节点已固化为 0-LLM replay：${addr}` : `单步节点已解除固化：${addr}`,
        );
        patchTask(active.id, (t) => ({
          ...t,
          singleStepPin: t.singleStepPin ? { ...t.singleStepPin, pinned: nextPinned } : undefined,
          dagNodes: t.dagNodes.map((n) =>
            n.id === nodeId
              ? {
                  ...n,
                  pinned: nextPinned,
                  pinnedAddress: nextPinned ? addr : undefined,
                  pinnable: true,
                }
              : n,
          ),
        }));
        return;
      }

      // 3. 沙箱预演模式：仅允许在节点完成后切换固化
      if (
        state.demoMode &&
        (node.pinnable || node.status === "succeeded" || node.status === "cached")
      ) {
        const nextPinned = !node.pinned;
        patchTask(active.id, (t) => ({
          ...t,
          dagNodes: t.dagNodes.map((n) =>
            n.id === nodeId
              ? {
                  ...n,
                  pinned: nextPinned,
                  pinnedAddress: nextPinned ? (n.capabilityId ?? "sandbox.pinned") : undefined,
                  pinnable: true,
                }
              : n,
          ),
        }));
      }
    },

    pinAllEligibleNodes: () => {
      const state = get();
      const active = selectActiveTask(state);
      if (!active) return;

      if (active.workflowSpec) {
        const res = applyPinAllWorkflowNodes(active.workflowSpec, active.runSnapshot);
        const pinnedMap = new Map<string, string>();
        for (const n of res.spec.nodes) {
          if (n.type === "generate" && n.pinned?.address) {
            pinnedMap.set(n.id, n.pinned.address);
          }
        }
        patchTask(active.id, (t) => ({
          ...t,
          workflowSpec: res.spec,
          dagNodes: t.dagNodes.map((n) => {
            const addr = pinnedMap.get(n.id);
            if (!addr) return n;
            return { ...n, pinned: true, pinnedAddress: addr, pinnable: true };
          }),
        }));
        return;
      }

      if (active.singleStepPin && !active.singleStepPin.pinned) {
        get().toggleNodePin("gen_single");
        return;
      }

      if (state.demoMode) {
        patchTask(active.id, (t) => ({
          ...t,
          dagNodes: t.dagNodes.map((n) =>
            n.kind === "generate" &&
            (n.pinnable || n.status === "succeeded" || n.status === "cached")
              ? {
                  ...n,
                  pinned: true,
                  pinnedAddress: n.capabilityId ?? "sandbox.pinned",
                  pinnable: true,
                }
              : n,
          ),
        }));
      }
    },

    rerunActiveTaskWithPins: async () => {
      const state = get();
      const source = selectActiveTask(state);
      if (!source) return;
      if (source.liveStatus === "running" || source.liveStatus === "planning") return;

      const pinnedGenNodes = source.dagNodes.filter((n) => n.kind === "generate" && n.pinned);
      if (pinnedGenNodes.length === 0) return;

      if (!state.demoMode) {
        if (!isMivoConfigured(state.mivoConfig) || !isLlmConfigured(state.llmConfig)) {
          set({ keysOpen: true });
          return;
        }
      }

      const taskId = crypto.randomUUID();
      const now = Date.now();
      const baseTitle = source.displayTitle.replace(/\s*·\s*0-LLM 重跑$/, "");
      const newTask: StudioTask = {
        id: taskId,
        prompt: source.prompt,
        displayTitle: `${baseTitle} · 0-LLM 重跑`,
        target: source.target,
        targetLabel: `${source.targetLabel} · 0-LLM`,
        params: { ...source.params },
        slotAssets: source.slotAssets,
        assets: source.assets,
        createdAt: new Date(now).toLocaleTimeString("zh-CN", { hour12: false }),
        startedAt: now,
        liveStatus: "running",
        liveTitle: "0-LLM 固化重跑启动中…",
        dagName: source.dagName,
        dagNodes: source.dagNodes.map((n) => ({
          ...n,
          status: n.id === "start" ? "succeeded" : "queued",
          elapsedMs: n.id === "start" ? 2 : undefined,
        })),
        dagEdges: source.dagEdges,
        steps: [],
        outputs: [],
        nodeTextOutputs: {},
        workflowSpec: source.workflowSpec ? structuredClone(source.workflowSpec) : undefined,
        resolvedSlots: source.resolvedSlots ? structuredClone(source.resolvedSlots) : undefined,
        singleStepPin: source.singleStepPin ? structuredClone(source.singleStepPin) : undefined,
        isPinnedRerun: true,
        inspectedNodeId: null,
        activeArtifactId: null,
      };

      const ac = new AbortController();
      taskControllers.set(taskId, ac);

      set((s) => ({
        phase: "theater",
        mobilePane: "theater",
        tasks: [newTask, ...s.tasks],
        activeTaskId: taskId,
      }));

      try {
        await bridge.rerunWithPins(
          {
            demoMode: state.demoMode,
            wfName: source.dagName,
            prompt: source.prompt,
            params: source.params,
            slotAssets: source.slotAssets,
            nodes: source.dagNodes,
            edges: source.dagEdges,
            workflowSpec: source.workflowSpec ? structuredClone(source.workflowSpec) : undefined,
            resolvedSlots: source.resolvedSlots ? structuredClone(source.resolvedSlots) : undefined,
            singleStepPin: source.singleStepPin ? structuredClone(source.singleStepPin) : undefined,
            mivo: state.mivoConfig,
            llm: state.llmConfig,
            onMivoGrantRenewed: (grant) => get().applyMivoGrant(grant),
          },
          buildTaskCallbacks(taskId),
          ac.signal,
        );
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          const message = err instanceof Error ? err.message : String(err);
          patchTask(taskId, (t) => ({
            ...t,
            liveStatus: "failed",
            liveTitle: message || "0-LLM 固化重跑失败",
            finishedAt: Date.now(),
            steps: [
              ...t.steps,
              {
                id: `step-err-${Date.now()}`,
                nodeId: "start",
                title: "0-LLM 重跑异常",
                tag: "ERROR",
                status: "failed",
                detail: message,
              },
            ],
          }));
        }
      } finally {
        if (taskControllers.get(taskId) === ac) taskControllers.delete(taskId);
      }
    },

    submitPrompt: async (override) => {
      const state = get();
      const target = override?.target ?? state.target;
      const targetChanged = Boolean(override?.target);
      const rawPrompt = (override?.prompt ?? state.prompt).trim();
      const params =
        override?.params ?? (targetChanged ? defaultParamsFor(target) : state.quickParams);

      const resolvedSlotMap = targetChanged
        ? defaultSlotsFor(target, state.demoMode)
        : state.slotValues;
      const slotAssets: FilledSlotAsset[] = override?.slotAssets ?? Object.values(resolvedSlotMap);

      const slotMapForValidation: Record<string, FilledSlotAsset> = override?.slotAssets
        ? Object.fromEntries(override.slotAssets.map((sa) => [sa.slotKey, sa]))
        : resolvedSlotMap;
      const validation = getSubmitValidation({
        target,
        prompt: rawPrompt,
        slotValues: slotMapForValidation,
        quickParams: params,
      });
      if (!validation.canSubmit) {
        // 真实直连模式下点快捷示例且该工作流需必填项时，自动切入工作流并预填文本，提示用户补齐后提交
        if (targetChanged) {
          set({
            target,
            quickParams: params,
            slotValues: resolvedSlotMap,
            ...(override?.prompt !== undefined ? { prompt: override.prompt } : {}),
          });
        }
        return;
      }

      // 真实直连模式下先校验 Mivo + LLM 配置
      if (!state.demoMode) {
        if (!isMivoConfigured(state.mivoConfig) || !isLlmConfigured(state.llmConfig)) {
          set({ keysOpen: true });
          return;
        }
      }

      const taskId = crypto.randomUUID();
      const now = Date.now();
      const assets = [...state.attachments];
      const displayTitle = buildDisplayTitle(rawPrompt, target, params, slotAssets);
      const wf = getActiveWorkflow(target);
      const initialNodes = wf ? wf.nodes.map((n) => ({ ...n, status: "queued" as const })) : [];
      const initialEdges = wf ? wf.edges : [];

      const newTask: StudioTask = {
        id: taskId,
        prompt: rawPrompt,
        displayTitle,
        target,
        targetLabel: getTargetLabel(target),
        params: { ...params },
        slotAssets,
        assets,
        createdAt: new Date(now).toLocaleTimeString("zh-CN", { hour12: false }),
        startedAt: now,
        liveStatus: "planning",
        liveTitle: state.demoMode ? "沙箱预演 · 规划任务…" : "正在连接 Mivo 与 LLM…",
        dagName: wf?.name ?? getTargetLabel(target),
        dagNodes: initialNodes,
        dagEdges: initialEdges,
        steps: [],
        outputs: [],
        nodeTextOutputs: {},
        inspectedNodeId: null,
        activeArtifactId: null,
      };

      const ac = new AbortController();
      taskControllers.set(taskId, ac);

      set((s) => ({
        phase: "theater",
        mobilePane: "theater",
        prompt: override?.prompt !== undefined ? s.prompt : "",
        attachments: [],
        target,
        quickParams: params,
        slotValues: targetChanged ? defaultSlotsFor(target, state.demoMode) : s.slotValues,
        tasks: [newTask, ...s.tasks],
        activeTaskId: taskId,
      }));

      try {
        await bridge.execute(
          {
            demoMode: state.demoMode,
            prompt: rawPrompt,
            target,
            params,
            assets,
            slotAssets,
            autoWorkflow: state.autoWorkflow,
            mivo: state.mivoConfig,
            llm: state.llmConfig,
            onMivoGrantRenewed: (grant) => get().applyMivoGrant(grant),
          },
          buildTaskCallbacks(taskId),
          ac.signal,
        );
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          const message = err instanceof Error ? err.message : String(err);
          patchTask(taskId, (t) => ({
            ...t,
            liveStatus: "failed",
            liveTitle: message || "执行中断",
            finishedAt: Date.now(),
            steps: [
              ...t.steps,
              {
                id: `step-err-${Date.now()}`,
                nodeId: "start",
                title: "执行异常",
                tag: "ERROR",
                status: "failed",
                detail: message,
              },
            ],
          }));
        }
      } finally {
        if (taskControllers.get(taskId) === ac) taskControllers.delete(taskId);
      }
    },

    confirmPlannedWorkflow: async (targetTaskId) => {
      const state = get();
      const task = targetTaskId
        ? state.tasks.find((t) => t.id === targetTaskId)
        : selectActiveTask(state);
      if (!task?.plannedWorkflow) return;
      if (task.liveStatus === "running" || task.liveStatus === "planning") return;

      taskControllers.get(task.id)?.abort();
      const ac = new AbortController();
      taskControllers.set(task.id, ac);

      patchTask(task.id, (t) => ({
        ...t,
        liveStatus: "running",
        liveTitle: `正在执行「${t.plannedWorkflow?.spec.meta.name || t.dagName}」…`,
        startedAt: Date.now(),
        finishedAt: undefined,
      }));

      try {
        await bridge.executePlannedWorkflow(
          {
            demoMode: state.demoMode,
            draft: task.plannedWorkflow,
            mivo: state.mivoConfig,
            llm: state.llmConfig,
            onMivoGrantRenewed: (grant) => get().applyMivoGrant(grant),
          },
          buildTaskCallbacks(task.id),
          ac.signal,
        );
        // 兜底：防止外层执行器在未推送终态事件时静默返回，导致界面停在 0% running
        if (!ac.signal.aborted) {
          const latest = get().tasks.find((t) => t.id === task.id);
          if (latest && latest.liveStatus === "running") {
            patchTask(task.id, (t) => ({
              ...t,
              liveStatus: "failed",
              liveTitle: "工作流未返回执行结果，请查看日志重试",
              finishedAt: Date.now(),
            }));
          }
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          const message = err instanceof Error ? err.message : String(err);
          patchTask(task.id, (t) => ({
            ...t,
            liveStatus: "failed",
            liveTitle: message || "工作流执行失败",
            finishedAt: Date.now(),
            steps: [
              ...t.steps,
              {
                id: `step-err-${Date.now()}`,
                nodeId: "start",
                title: "工作流执行异常",
                tag: "ERROR",
                status: "failed",
                detail: message,
              },
            ],
          }));
        }
      } finally {
        if (taskControllers.get(task.id) === ac) taskControllers.delete(task.id);
      }
    },

    revisePlannedWorkflow: async (instruction, targetTaskId) => {
      const clean = instruction.trim();
      if (!clean) return;
      const state = get();
      const task = targetTaskId
        ? state.tasks.find((t) => t.id === targetTaskId)
        : selectActiveTask(state);
      if (!task?.plannedWorkflow || task.revisingPlan) return;

      taskControllers.get(task.id)?.abort();
      const ac = new AbortController();
      taskControllers.set(task.id, ac);

      patchTask(task.id, (t) => ({
        ...t,
        revisingPlan: true,
        liveStatus: "planning",
        liveTitle: "正在按你的意见微调工作流…",
        finishedAt: undefined,
      }));

      try {
        await bridge.revisePlannedWorkflow(
          {
            demoMode: state.demoMode,
            draft: task.plannedWorkflow,
            instruction: clean,
            mivo: state.mivoConfig,
            llm: state.llmConfig,
            onMivoGrantRenewed: (grant) => get().applyMivoGrant(grant),
          },
          buildTaskCallbacks(task.id),
          ac.signal,
        );
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          const message = err instanceof Error ? err.message : String(err);
          patchTask(task.id, (t) => ({
            ...t,
            liveStatus: "awaiting_confirm",
            liveTitle: `微调失败：${message}`,
            steps: [
              ...t.steps,
              {
                id: `step-revise-err-${Date.now()}`,
                nodeId: "start",
                title: "微调工作流失败",
                tag: "WARN",
                status: "failed",
                detail: message,
              },
            ],
          }));
        }
      } finally {
        patchTask(task.id, (t) => ({ ...t, revisingPlan: false }));
        if (taskControllers.get(task.id) === ac) taskControllers.delete(task.id);
      }
    },

    fallbackPlannedToSingle: async (targetTaskId) => {
      const state = get();
      const task = targetTaskId
        ? state.tasks.find((t) => t.id === targetTaskId)
        : selectActiveTask(state);
      if (!task) return;

      taskControllers.get(task.id)?.abort();
      const ac = new AbortController();
      taskControllers.set(task.id, ac);

      patchTask(task.id, (t) => ({
        ...t,
        plannedWorkflow: undefined,
        targetLabel: "智能路由",
        liveStatus: "planning",
        liveTitle: "已切换为单步智能路由…",
        startedAt: Date.now(),
        finishedAt: undefined,
        steps: [
          ...t.steps,
          {
            id: `step-single-fallback-${Date.now()}`,
            nodeId: "start",
            title: "改走单步智能路由",
            tag: "SINGLE STEP",
            status: "succeeded",
            detail: "跳过多步工作流，直接单步路由执行",
          },
        ],
      }));

      try {
        await bridge.execute(
          {
            demoMode: state.demoMode,
            prompt: task.prompt,
            target: { type: "auto" },
            params: task.params,
            assets: task.assets,
            slotAssets: task.slotAssets,
            autoWorkflow: { enabled: false, executionMode: state.autoWorkflow.executionMode },
            forceSingleStep: true,
            mivo: state.mivoConfig,
            llm: state.llmConfig,
            onMivoGrantRenewed: (grant) => get().applyMivoGrant(grant),
          },
          buildTaskCallbacks(task.id),
          ac.signal,
        );
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          const message = err instanceof Error ? err.message : String(err);
          patchTask(task.id, (t) => ({
            ...t,
            liveStatus: "failed",
            liveTitle: message || "单步执行失败",
            finishedAt: Date.now(),
          }));
        }
      } finally {
        if (taskControllers.get(task.id) === ac) taskControllers.delete(task.id);
      }
    },

    triggerUnknownPreview: () => {
      const task = selectActiveTask(get());
      if (!task) return;
      const targetNode = task.dagNodes.find((n) => n.kind === "generate");
      if (!targetNode) return;
      patchTask(task.id, (t) => ({
        ...t,
        liveStatus: "unknown",
        liveTitle: "结果不明 · 已熔断防双扣",
        dagNodes: t.dagNodes.map((n) => (n.id === targetNode.id ? { ...n, status: "unknown" } : n)),
        steps: [
          ...t.steps.filter((st) => st.id !== "step-unknown"),
          {
            id: "step-unknown",
            nodeId: targetNode.id,
            title: `${targetNode.title} 上游状态不明`,
            tag: "UNKNOWN GUARD",
            status: "unknown",
            detail: "已阻断自动重发，请核实后再人工放行 #resume",
          },
        ],
      }));
    },

    resolveUnknown: async () => {
      const state = get();
      const task = selectActiveTask(state);
      if (!task) return;
      taskControllers.get(task.id)?.abort();
      const ac = new AbortController();
      taskControllers.set(task.id, ac);

      patchTask(task.id, (t) => ({ ...t, liveStatus: "running", finishedAt: undefined }));
      try {
        await bridge.resumeAfterUnknown(
          {
            demoMode: state.demoMode,
            target: task.target,
            nodes: task.dagNodes,
            engineRunId: task.engineRunId,
            plannedSpec: task.plannedWorkflow?.spec,
            mivo: state.mivoConfig,
            llm: state.llmConfig,
            onMivoGrantRenewed: (grant) => get().applyMivoGrant(grant),
          },
          buildTaskCallbacks(task.id, true),
          ac.signal,
        );
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          const message = err instanceof Error ? err.message : String(err);
          patchTask(task.id, (t) => ({
            ...t,
            liveStatus: "failed",
            liveTitle: message || "续跑失败",
            finishedAt: Date.now(),
          }));
        }
      } finally {
        if (taskControllers.get(task.id) === ac) taskControllers.delete(task.id);
      }
    },

    cancelActiveTask: () => {
      const task = selectActiveTask(get());
      if (!task) return;
      taskControllers.get(task.id)?.abort();
      taskControllers.delete(task.id);
      patchTask(task.id, (t) => ({
        ...t,
        liveStatus: "idle",
        liveTitle: "已停止",
        finishedAt: Date.now(),
      }));
    },

    resetToHome: () => {
      set({ phase: "home" });
    },
  };
});
