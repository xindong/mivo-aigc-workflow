import { CAPABILITY_PRESETS, INITIAL_PROVIDERS, WORKFLOW_PRESETS } from "@/lib/mock-catalog";
import { type StudioBridge, createUiPreviewBridge } from "@/lib/studio-bridge";
import type {
  AttachedAsset,
  FilledSlotAsset,
  PromptMode,
  ProviderConfig,
  StudioTask,
  TargetSelection,
  ViewPhase,
  WorkflowAssetSlot,
  WorkflowPreset,
} from "@/lib/studio-types";
import { create } from "zustand";

const bridge: StudioBridge = createUiPreviewBridge();
const taskControllers = new Map<string, AbortController>();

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

function defaultSlotsFor(target: TargetSelection): Record<string, FilledSlotAsset> {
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

interface StudioState {
  phase: ViewPhase;
  demoMode: boolean;
  providers: ProviderConfig[];
  keysOpen: boolean;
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
  setKeysOpen: (v: boolean) => void;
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
  updateProvider: (id: string, patch: Partial<Pick<ProviderConfig, "apiKey" | "baseUrl">>) => void;

  submitPrompt: (override?: {
    prompt?: string;
    target?: TargetSelection;
    params?: Record<string, string>;
    slotAssets?: FilledSlotAsset[];
  }) => Promise<void>;
  triggerUnknownPreview: () => void;
  resolveUnknown: () => Promise<void>;
  cancelActiveTask: () => void;
  resetToHome: () => void;
}

export const useStudioStore = create<StudioState>((set, get) => {
  const patchTask = (taskId: string, updater: (t: StudioTask) => StudioTask) => {
    set((s) => ({
      tasks: s.tasks.map((t) => (t.id === taskId ? updater(t) : t)),
    }));
  };

  return {
    phase: "home",
    demoMode: true,
    providers: bridge.loadProviders(INITIAL_PROVIDERS),
    keysOpen: false,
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

    setDemoMode: (demoMode) => set({ demoMode }),
    setKeysOpen: (keysOpen) => set({ keysOpen }),
    setDagExpanded: (dagExpanded) => set({ dagExpanded }),
    setMobilePane: (mobilePane) => set({ mobilePane }),
    setPrompt: (prompt) => set({ prompt }),
    setTarget: (target) =>
      set({
        target,
        quickParams: defaultParamsFor(target),
        slotValues: defaultSlotsFor(target),
      }),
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
      const next = { ...get().slotValues };
      for (const slot of wf.inputSlots) {
        if (next[slot.key]) continue;
        const preset = slot.presets.find((p) => p.id === slot.defaultPresetId) ?? slot.presets[0];
        if (!preset) continue;
        next[slot.key] = {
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
      set({ slotValues: next });
    },
    addAttachment: (asset) => set((s) => ({ attachments: [...s.attachments, asset] })),
    removeAttachment: (id) =>
      set((s) => ({ attachments: s.attachments.filter((item) => item.id !== id) })),

    selectTask: (taskId) =>
      set({
        activeTaskId: taskId,
        mobilePane: "theater",
      }),

    setInspectedNodeId: (nodeId) => {
      const task = selectActiveTask(get());
      if (!task) return;
      const nextNodeId = task.inspectedNodeId === nodeId ? null : nodeId;
      const nodeArts = nextNodeId
        ? task.outputs.filter((o) => o.nodeId === nextNodeId)
        : task.outputs;
      patchTask(task.id, (t) => ({
        ...t,
        inspectedNodeId: nextNodeId,
        activeArtifactId: nodeArts[0]?.id ?? null,
      }));
    },

    setActiveArtifactId: (artifactId) => {
      const task = selectActiveTask(get());
      if (!task) return;
      patchTask(task.id, (t) => ({ ...t, activeArtifactId: artifactId }));
    },

    setLightboxId: (lightboxId) => set({ lightboxId }),

    toggleNodePin: (nodeId) => {
      const task = selectActiveTask(get());
      if (!task) return;
      patchTask(task.id, (t) => ({
        ...t,
        dagNodes: t.dagNodes.map((n) => (n.id === nodeId ? { ...n, pinned: !n.pinned } : n)),
      }));
    },

    updateProvider: (id, patch) =>
      set((s) => {
        const next = s.providers.map((p) => (p.id === id ? { ...p, ...patch } : p));
        bridge.persistProviders(next);
        return { providers: next };
      }),

    submitPrompt: async (override) => {
      const state = get();
      const target = override?.target ?? state.target;
      const promptMode = getPromptMode(target);
      const promptText =
        promptMode === "none" && !override?.prompt ? "" : (override?.prompt ?? state.prompt).trim();

      const params =
        override?.params ??
        (override?.target ? defaultParamsFor(override.target) : state.quickParams);

      const resolvedSlotMap = override?.target
        ? defaultSlotsFor(override.target)
        : state.slotValues;
      const slotAssets = override?.slotAssets ?? Object.values(resolvedSlotMap);

      if (promptMode === "required" && !promptText) return;
      if (!override?.slotAssets && getMissingRequiredSlots(target, resolvedSlotMap).length > 0) {
        return;
      }

      const assets = state.attachments;
      const targetLabel = getTargetLabel(target);
      const optionSummary = Object.values(params).filter(Boolean).join(" · ");
      const displayTitle =
        promptText ||
        [targetLabel, optionSummary].filter(Boolean).join(" · ") ||
        `${targetLabel} 任务`;

      const taskId = crypto.randomUUID();
      const ac = new AbortController();
      taskControllers.set(taskId, ac);

      const newTask: StudioTask = {
        id: taskId,
        prompt: promptText,
        displayTitle,
        target,
        targetLabel,
        params,
        slotAssets,
        assets,
        createdAt: new Date().toLocaleTimeString("zh-CN", { hour12: false }),
        startedAt: Date.now(),
        liveStatus: "planning",
        liveTitle: "正在进入生成…",
        dagName: targetLabel,
        dagNodes: [],
        dagEdges: [],
        steps: [],
        outputs: [],
        nodeTextOutputs: {},
        inspectedNodeId: null,
        activeArtifactId: null,
      };

      set((s) => ({
        phase: "theater",
        mobilePane: "theater",
        prompt: "",
        attachments: [],
        target,
        quickParams: params,
        slotValues: resolvedSlotMap,
        tasks: [newTask, ...s.tasks],
        activeTaskId: taskId,
      }));

      try {
        await bridge.execute(
          { prompt: promptText, target, params, assets, slotAssets },
          {
            onStatus: (liveStatus, liveTitle) =>
              patchTask(taskId, (t) => ({
                ...t,
                liveStatus,
                liveTitle,
                finishedAt:
                  liveStatus === "succeeded" || liveStatus === "failed" ? Date.now() : t.finishedAt,
              })),
            onDagInit: (dagName, dagNodes, dagEdges) =>
              patchTask(taskId, (t) => ({ ...t, dagName, dagNodes, dagEdges })),
            onNodePatch: (nodeId, patch) =>
              patchTask(taskId, (t) => ({
                ...t,
                dagNodes: t.dagNodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
              })),
            onStepUpsert: (step) =>
              patchTask(taskId, (t) => {
                const exists = t.steps.some((st) => st.id === step.id);
                return {
                  ...t,
                  steps: exists
                    ? t.steps.map((st) => (st.id === step.id ? { ...st, ...step } : st))
                    : [...t.steps, step],
                };
              }),
            onArtifact: (art) =>
              patchTask(taskId, (t) => {
                const nextOutputs = [art, ...t.outputs];
                return {
                  ...t,
                  outputs: nextOutputs,
                  activeArtifactId: t.inspectedNodeId ? t.activeArtifactId : art.id,
                };
              }),
            onTextOutput: (nodeId, output) =>
              patchTask(taskId, (t) => ({
                ...t,
                nodeTextOutputs: { ...t.nodeTextOutputs, [nodeId]: output },
              })),
          },
          ac.signal,
        );
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          patchTask(taskId, (t) => ({
            ...t,
            liveStatus: "failed",
            liveTitle: "执行中断",
            finishedAt: Date.now(),
          }));
        }
      } finally {
        if (taskControllers.get(taskId) === ac) taskControllers.delete(taskId);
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
      const task = selectActiveTask(get());
      if (!task) return;
      taskControllers.get(task.id)?.abort();
      const ac = new AbortController();
      taskControllers.set(task.id, ac);

      patchTask(task.id, (t) => ({ ...t, liveStatus: "running", finishedAt: undefined }));
      try {
        await bridge.resumeAfterUnknown(
          task.dagNodes,
          {
            onStatus: (liveStatus, liveTitle) =>
              patchTask(task.id, (t) => ({
                ...t,
                liveStatus,
                liveTitle,
                finishedAt: liveStatus === "succeeded" ? Date.now() : t.finishedAt,
              })),
            onDagInit: (dagName, dagNodes, dagEdges) =>
              patchTask(task.id, (t) => ({ ...t, dagName, dagNodes, dagEdges })),
            onNodePatch: (nodeId, patch) =>
              patchTask(task.id, (t) => ({
                ...t,
                dagNodes: t.dagNodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
              })),
            onStepUpsert: (step) =>
              patchTask(task.id, (t) => {
                const cleaned = t.steps.filter((st) => st.id !== "step-unknown");
                const exists = cleaned.some((st) => st.id === step.id);
                return {
                  ...t,
                  steps: exists
                    ? cleaned.map((st) => (st.id === step.id ? { ...st, ...step } : st))
                    : [...cleaned, step],
                };
              }),
            onArtifact: (art) =>
              patchTask(task.id, (t) => ({
                ...t,
                outputs: [art, ...t.outputs],
                activeArtifactId: art.id,
              })),
            onTextOutput: (nodeId, output) =>
              patchTask(task.id, (t) => ({
                ...t,
                nodeTextOutputs: { ...t.nodeTextOutputs, [nodeId]: output },
              })),
          },
          ac.signal,
        );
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
