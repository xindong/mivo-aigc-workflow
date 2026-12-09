import type { SlotInputValue, WorkflowSpec } from "@miragari/aigc-workflow";
import type { MivoAuthGrant } from "./mivo-auth";
import { CAPABILITY_PRESETS, WORKFLOW_PRESETS } from "./mock-catalog";
import {
  executePlannedRealWorkflow,
  executeRealStudioRun,
  rerunRealSingleStepReplay,
  rerunRealWorkflowWithPins,
  resumeRealWorkflowRun,
  revisePlannedRealWorkflow,
} from "./real-engine";
import type {
  ArtifactOutput,
  AttachedAsset,
  AutoWorkflowConfig,
  DagDisplayEdge,
  DagDisplayNode,
  FilledSlotAsset,
  LiveStatus,
  LlmConnectionConfig,
  MivoConnectionConfig,
  NodeTextOutput,
  PlannedWorkflowDraft,
  SingleStepPinState,
  TargetSelection,
  TheaterStep,
  WorkflowRunContext,
} from "./studio-types";
import { deriveDagDisplay } from "./workflows/helpers";

export interface ExecutionCallbacks {
  onStatus: (status: LiveStatus, title: string) => void;
  onDagInit: (wfName: string, nodes: DagDisplayNode[], edges: DagDisplayEdge[]) => void;
  onNodePatch: (nodeId: string, patch: Partial<DagDisplayNode>) => void;
  onStepUpsert: (step: TheaterStep) => void;
  onArtifact: (artifact: ArtifactOutput) => void;
  onTextOutput: (nodeId: string, output: NodeTextOutput) => void;
  onRunId?: (runId: string) => void;
  onPlanReady?: (draft: PlannedWorkflowDraft) => void;
  onWorkflowContext?: (ctx: WorkflowRunContext) => void;
  onSingleStepCompiled?: (pin: SingleStepPinState) => void;
}

export interface StudioBridge {
  execute(
    input: {
      demoMode: boolean;
      prompt: string;
      target: TargetSelection;
      params: Record<string, string>;
      assets: AttachedAsset[];
      slotAssets: FilledSlotAsset[];
      autoWorkflow?: AutoWorkflowConfig;
      forceSingleStep?: boolean;
      mivo: MivoConnectionConfig;
      llm: LlmConnectionConfig;
      onMivoGrantRenewed?: (grant: MivoAuthGrant) => void;
    },
    cb: ExecutionCallbacks,
    signal: AbortSignal,
  ): Promise<void>;
  executePlannedWorkflow(
    input: {
      demoMode: boolean;
      draft: PlannedWorkflowDraft;
      mivo: MivoConnectionConfig;
      llm: LlmConnectionConfig;
      onMivoGrantRenewed?: (grant: MivoAuthGrant) => void;
    },
    cb: ExecutionCallbacks,
    signal: AbortSignal,
  ): Promise<void>;
  revisePlannedWorkflow(
    input: {
      demoMode: boolean;
      draft: PlannedWorkflowDraft;
      instruction: string;
      mivo: MivoConnectionConfig;
      llm: LlmConnectionConfig;
      onMivoGrantRenewed?: (grant: MivoAuthGrant) => void;
    },
    cb: ExecutionCallbacks,
    signal: AbortSignal,
  ): Promise<PlannedWorkflowDraft>;
  resumeAfterUnknown(
    input: {
      demoMode: boolean;
      target: TargetSelection;
      nodes: DagDisplayNode[];
      engineRunId?: string;
      plannedSpec?: WorkflowSpec;
      mivo: MivoConnectionConfig;
      llm: LlmConnectionConfig;
      onMivoGrantRenewed?: (grant: MivoAuthGrant) => void;
    },
    cb: ExecutionCallbacks,
    signal: AbortSignal,
  ): Promise<void>;
  rerunWithPins(
    input: {
      demoMode: boolean;
      wfName: string;
      prompt: string;
      params: Record<string, string>;
      slotAssets: FilledSlotAsset[];
      nodes: DagDisplayNode[];
      edges: DagDisplayEdge[];
      workflowSpec?: WorkflowSpec;
      resolvedSlots?: Record<string, SlotInputValue | undefined>;
      singleStepPin?: SingleStepPinState;
      mivo: MivoConnectionConfig;
      llm: LlmConnectionConfig;
      onMivoGrantRenewed?: (grant: MivoAuthGrant) => void;
    },
    cb: ExecutionCallbacks,
    signal: AbortSignal,
  ): Promise<void>;
}

function clockNow(): string {
  return new Date().toLocaleTimeString("zh-CN", { hour12: false });
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const id = window.setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(id);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

const ART_PALETTES: Array<{ palette: [string, string, string]; accent: string }> = [
  { palette: ["#2a0f1c", "#c2410c", "#ffb86b"], accent: "#ffe6a8" },
  { palette: ["#0c0a24", "#3b2a8f", "#9a7bff"], accent: "#ff7ad9" },
  { palette: ["#04202b", "#0f6b6e", "#6fe0c8"], accent: "#e2fff7" },
  { palette: ["#2a1530", "#c04a7a", "#ffb4a2"], accent: "#fff1c9" },
  { palette: ["#161030", "#745ef5", "#58e0d1"], accent: "#ac98ff" },
];

interface DemoMediaItem {
  url?: string;
  ratio: string;
  dimensions: string;
  label: string;
  durationSec?: number;
  fileName?: string;
}

const DEMO_IMAGES: DemoMediaItem[] = [
  { url: "/demo-assets/img-21x9.png", ratio: "21:9", dimensions: "2194×918", label: "超宽影院" },
  { url: "/demo-assets/img-16x9.jpg", ratio: "16:9", dimensions: "1376×768", label: "宽屏镜头" },
  { url: "/demo-assets/img-1x1-a.jpg", ratio: "1:1", dimensions: "2048×2048", label: "方构图" },
  { url: "/demo-assets/img-9x21.png", ratio: "9:21", dimensions: "1030×2410", label: "超长竖版" },
  { url: "/demo-assets/img-3x1.png", ratio: "3:1", dimensions: "2172×724", label: "全景横幅" },
  { url: "/demo-assets/img-4x3.png", ratio: "4:3", dimensions: "1200×896", label: "经典 4:3" },
  { url: "/demo-assets/img-3x4.jpg", ratio: "3:4", dimensions: "1280×1707", label: "竖版海报" },
  { url: "/demo-assets/img-3x2.jpg", ratio: "3:2", dimensions: "1248×832", label: "胶片 3:2" },
  { url: "/demo-assets/img-9x14.jpg", ratio: "9:14", dimensions: "1440×2304", label: "竖屏主图" },
  { url: "/demo-assets/img-1x1-b.jpg", ratio: "1:1", dimensions: "2048×2048", label: "方图备选" },
];

const DEMO_VIDEOS: DemoMediaItem[] = [
  {
    url: "/demo-assets/vid-16x9.mp4",
    ratio: "16:9",
    dimensions: "1280×720",
    durationSec: 6.1,
    label: "16:9 电影横屏",
  },
  {
    url: "/demo-assets/vid-9x16.mp4",
    ratio: "9:16",
    dimensions: "496×864",
    durationSec: 4.0,
    label: "9:16 短视频竖屏",
  },
  {
    url: "/demo-assets/vid-1x1.mp4",
    ratio: "1:1",
    dimensions: "960×960",
    durationSec: 10.1,
    label: "1:1 方屏镜头",
  },
  {
    url: "/demo-assets/vid-3x4.mp4",
    ratio: "3:4",
    dimensions: "560×752",
    durationSec: 5.1,
    label: "3:4 竖构图",
  },
  {
    url: "/demo-assets/vid-4x3.mp4",
    ratio: "4:3",
    dimensions: "1112×834",
    durationSec: 5.0,
    label: "4:3 复古画幅",
  },
];

const DEMO_MODELS: DemoMediaItem[] = [
  {
    ratio: "1:1",
    dimensions: "1.1 MB · GLB",
    label: "PBR 高精度网格",
    fileName: "character-pbr-high.glb",
  },
  {
    ratio: "1:1",
    dimensions: "1.4 MB · GLB",
    label: "四边面重拓扑 LOD",
    fileName: "character-quad-lod.glb",
  },
];

function pickDemoItemsForNode(
  node: DagDisplayNode,
  cursors: { img: number; vid: number; m3d: number },
): DemoMediaItem[] {
  const fallbackImg: DemoMediaItem = {
    url: "/demo-assets/img-16x9.jpg",
    ratio: "16:9",
    dimensions: "1376×768",
    label: "宽屏镜头",
  };
  const fallbackVid: DemoMediaItem = {
    url: "/demo-assets/vid-16x9.mp4",
    ratio: "16:9",
    dimensions: "1280×720",
    durationSec: 6.1,
    label: "16:9 电影横屏",
  };
  const fallbackModel: DemoMediaItem = {
    ratio: "1:1",
    dimensions: "1.1 MB · GLB",
    label: "PBR 高精度网格",
    fileName: "character-pbr-high.glb",
  };

  if (node.capabilityId === "image.seedream-layer-separation") {
    const out: DemoMediaItem[] = [];
    for (let i = 0; i < 3; i++) {
      const base = DEMO_IMAGES[cursors.img % DEMO_IMAGES.length] ?? fallbackImg;
      cursors.img += 1;
      out.push({
        ...base,
        label: i === 0 ? "前景图层 PNG" : i === 1 ? "主体图层 PNG" : "背景图层 PNG",
      });
    }
    return out;
  }
  if (node.mediaKind === "video") {
    const item = DEMO_VIDEOS[cursors.vid % DEMO_VIDEOS.length] ?? fallbackVid;
    cursors.vid += 1;
    return [item];
  }
  if (node.mediaKind === "model3d") {
    const item = DEMO_MODELS[cursors.m3d % DEMO_MODELS.length] ?? fallbackModel;
    cursors.m3d += 1;
    return [item];
  }
  const item = DEMO_IMAGES[cursors.img % DEMO_IMAGES.length] ?? fallbackImg;
  cursors.img += 1;
  return [item];
}

function buildSandboxGraph(
  prompt: string,
  target: TargetSelection,
): {
  wfName: string;
  nodes: DagDisplayNode[];
  edges: DagDisplayEdge[];
  llmFieldHints: Map<string, string[]>;
} {
  const llmFieldHints = new Map<string, string[]>();

  if (target.type === "workflow") {
    const wf = WORKFLOW_PRESETS.find((w) => w.id === target.id) ?? WORKFLOW_PRESETS[0];
    if (wf) {
      for (const n of wf.spec.nodes) {
        if (n.type === "llm" && n.outputFields?.length) {
          llmFieldHints.set(
            n.id,
            n.outputFields.map((f) => `${f.name}（${f.description ?? "结构化字段"}）`),
          );
        }
      }
      return {
        wfName: wf.name,
        nodes: wf.nodes.map((n) => ({ ...n, status: "queued" })),
        edges: wf.edges,
        llmFieldHints,
      };
    }
  }

  if (target.type === "capability") {
    const cap = CAPABILITY_PRESETS.find((c) => c.id === target.id) ?? CAPABILITY_PRESETS[0];
    if (cap) {
      return {
        wfName: cap.name,
        nodes: [
          { id: "start", kind: "start", title: "输入", col: 0, status: "queued" },
          {
            id: "route",
            kind: "llm",
            title: "参数编译",
            mediaKind: "llm",
            col: 1,
            status: "queued",
          },
          {
            id: "gen",
            kind: "generate",
            title: cap.name,
            capabilityId: cap.id,
            mediaKind: cap.mediaKind,
            col: 2,
            status: "queued",
          },
          { id: "end", kind: "end", title: "产物", col: 3, status: "queued" },
        ],
        edges: [
          { id: "e1", from: "start", to: "route" },
          { id: "e2", from: "route", to: "gen" },
          { id: "e3", from: "gen", to: "end" },
        ],
        llmFieldHints,
      };
    }
  }

  // Auto mode: infer capability from prompt keywords
  const lower = prompt.toLowerCase();
  const inferredCap =
    lower.includes("3d") || lower.includes("模型") || lower.includes("glb")
      ? CAPABILITY_PRESETS.find((c) => c.id === "model3d.tripo")
      : lower.includes("视频") || lower.includes("短片") || lower.includes("推镜")
        ? CAPABILITY_PRESETS.find((c) => c.id === "video.seedance-2.5")
        : lower.includes("抠图") || lower.includes("去背景")
          ? CAPABILITY_PRESETS.find((c) => c.id === "tool.remove-background")
          : lower.includes("超清") || lower.includes("放大")
            ? CAPABILITY_PRESETS.find((c) => c.id === "tool.super-resolution")
            : CAPABILITY_PRESETS.find((c) => c.id === "image.seedream");

  const cap = inferredCap ?? {
    id: "image.seedream",
    name: "Seedream 5.5",
    mediaKind: "image" as const,
  };
  return {
    wfName: `智能路由 · ${cap.name}`,
    nodes: [
      { id: "start", kind: "start", title: "输入", col: 0, status: "queued" },
      { id: "route", kind: "llm", title: "智能路由", mediaKind: "llm", col: 1, status: "queued" },
      {
        id: "gen",
        kind: "generate",
        title: cap.name,
        capabilityId: cap.id,
        mediaKind: cap.mediaKind,
        col: 2,
        status: "queued",
      },
      { id: "end", kind: "end", title: "产物", col: 3, status: "queued" },
    ],
    edges: [
      { id: "e1", from: "start", to: "route" },
      { id: "e2", from: "route", to: "gen" },
      { id: "e3", from: "gen", to: "end" },
    ],
    llmFieldHints,
  };
}

function looksLikeMultiStepPrompt(prompt: string): boolean {
  const text = prompt.trim();
  if (!text) return false;
  return /先.{1,20}(再|然后|接着|最后)|生成.{1,16}[，,、和与].{0,6}(再|在)?生成|再(把|让|将|生成|转|做|合|拍)|然后.{1,18}(玩|合成|视频|3d|放大|抠图|生图)|步骤|多步|工作流|分镜/.test(
    text,
  );
}

function buildSandboxPlannedSpec(prompt: string): WorkflowSpec {
  const hasVideo = /视频|玩耍|动起来|短片|镜头|运镜|动画/i.test(prompt);
  const has3d = /3d|模型|手办|glb/i.test(prompt);
  const finalKind = hasVideo ? "video" : has3d ? "model3d" : "image";
  return {
    format: "aigc-workflow",
    version: 1,
    meta: {
      id: `wf.auto-${Date.now().toString(36)}`,
      name: hasVideo
        ? "动态编排 · 并行生图转视频流"
        : has3d
          ? "动态编排 · 角色设定转 3D 资产流"
          : "动态编排 · 多阶段创作流",
      version: "1.0.0",
      summary: `基于「${prompt.slice(0, 48)}」自动规划的多步工作流（测试预演）`,
    },
    slots: [{ name: "prompt", kind: "text", label: "创作描述", required: true }],
    nodes: [
      { id: "start", type: "start", title: "输入" },
      {
        id: "plan_prompts",
        type: "llm",
        mode: "json",
        title: "拆解多步分镜词",
        prompt: "将用户多步描述拆解为主体 A、主体 B 与合成镜头提示词：{{start.slots.prompt}}",
        outputFields: [
          { name: "subject_a", description: "主体 A 精修提示词" },
          { name: "subject_b", description: "主体 B 精修提示词" },
          { name: "final_prompt", description: "最终融合/动态镜头提示词" },
        ],
      },
      {
        id: "gen_a",
        type: "generate",
        title: "并行生图 · 主体 A",
        prompt: "{{plan_prompts.fields.subject_a}}",
        target: "image.seedream",
        outputKind: "image",
      },
      {
        id: "gen_b",
        type: "generate",
        title: "并行生图 · 主体 B",
        prompt: "{{plan_prompts.fields.subject_b}}",
        target: "image.nano-banana",
        outputKind: "image",
      },
      {
        id: "gen_final",
        type: "generate",
        title: hasVideo ? "联动视频合成" : has3d ? "3D 网格建模" : "终稿融合精修",
        prompt: "{{plan_prompts.fields.final_prompt}}",
        target: hasVideo ? "video.seedance-2.5" : has3d ? "model3d.tripo" : "image.seedream",
        outputKind: finalKind,
        assetBindings: [
          { source: "{{gen_a.outputs.0}}", roleHint: "主体 A 参考" },
          { source: "{{gen_b.outputs.0}}", roleHint: "主体 B 参考" },
        ],
      },
      { id: "end", type: "end", title: "产物" },
    ],
    edges: [
      { from: "start", to: "plan_prompts" },
      { from: "plan_prompts", to: "gen_a" },
      { from: "plan_prompts", to: "gen_b" },
      { from: "gen_a", to: "gen_final" },
      { from: "gen_b", to: "gen_final" },
      { from: "gen_final", to: "end" },
    ],
    outputs: [{ name: "final", source: "{{gen_final.outputs}}", kind: finalKind }],
  };
}

async function runSandboxNodes(
  graph: {
    wfName: string;
    nodes: DagDisplayNode[];
    edges: DagDisplayEdge[];
    llmFieldHints: Map<string, string[]>;
  },
  input: {
    prompt: string;
    params: Record<string, string>;
    slotAssets: FilledSlotAsset[];
    llmModel: string;
  },
  cb: ExecutionCallbacks,
  signal: AbortSignal,
): Promise<void> {
  const { wfName, nodes, edges, llmFieldHints } = graph;
  cb.onDagInit(wfName, nodes, edges);
  cb.onStatus("planning", `测试预演 · 规划「${wfName}」…`);
  await sleep(220, signal);

  cb.onNodePatch("start", { status: "succeeded", elapsedMs: 6 });

  const cursors = {
    img: Math.floor(Math.random() * DEMO_IMAGES.length),
    vid: Math.floor(Math.random() * DEMO_VIDEOS.length),
    m3d: 0,
  };
  let artIdx = Math.floor(Math.random() * ART_PALETTES.length);

  // 按拓扑列 col 分组并发执行，真实还原 DAG 扇出与汇聚节奏
  const maxCol = Math.max(...nodes.map((n) => n.col));
  for (let col = 1; col <= maxCol; col++) {
    const colNodes = nodes.filter((n) => n.col === col && n.kind !== "start" && n.kind !== "end");
    if (colNodes.length === 0) continue;

    cb.onStatus(
      "running",
      colNodes.length > 1
        ? `测试并发执行 ${colNodes.length} 个节点…`
        : `测试执行 · ${colNodes[0]?.title ?? ""}`,
    );

    await Promise.all(
      colNodes.map(async (node, idx) => {
        cb.onNodePatch(node.id, { status: "running" });
        cb.onStepUpsert({
          id: `step-${node.id}`,
          nodeId: node.id,
          title: node.title,
          tag: node.kind === "llm" ? `${input.llmModel} (测试)` : (node.capabilityId ?? node.kind),
          status: "running",
          detail: node.kind === "llm" ? "生成结构化分镜与提示词…" : "模拟 Mivo x-mivo 轮询中…",
        });

        const t0 = performance.now();
        await sleep(380 + idx * 140 + Math.floor(Math.random() * 220), signal);
        const elapsedMs = Math.round(performance.now() - t0);

        cb.onNodePatch(node.id, { status: "succeeded", elapsedMs });

        if (node.kind === "llm") {
          const hints = llmFieldHints.get(node.id) ?? [];
          const paramsLine = Object.entries(input.params)
            .map(([k, v]) => `${k}=${v}`)
            .join(" · ");
          const slotsLine = input.slotAssets.map((s) => `${s.slotLabel}:${s.name}`).join(" / ");
          cb.onStepUpsert({
            id: `step-${node.id}`,
            nodeId: node.id,
            title: node.title,
            tag: `${input.llmModel} (测试)`,
            status: "succeeded",
            latencyMs: elapsedMs,
            detail: hints.length
              ? `已输出 ${hints.length} 个结构化下游字段`
              : "意图与协议参数编译就绪",
          });
          cb.onTextOutput(node.id, {
            title: `${node.title}（测试预览）`,
            model: `${input.llmModel || "自定义 LLM"} · Sandbox`,
            createdAt: clockNow(),
            content: [
              `工作流：${wfName}`,
              input.prompt.trim()
                ? `创意输入：${input.prompt.trim()}`
                : "驱动模式：素材 + 选项驱动",
              slotsLine ? `素材绑定：${slotsLine}` : "",
              paramsLine ? `选项参数：${paramsLine}` : "",
              hints.length
                ? `\n结构化输出字段：\n${hints.map((h) => `• ${h}`).join("\n")}`
                : "\n已编译为 Mivo 标准协议参数并派发至下游节点。",
              "\n提示：在右上角「Keys」配好 Mivo + LLM 并切换为「直连」即可发起真实推理与生成。",
            ]
              .filter(Boolean)
              .join("\n"),
          });
          return;
        }

        if (node.kind === "generate") {
          const items = pickDemoItemsForNode(node, cursors);
          cb.onNodePatch(node.id, {
            pinnable: true,
            ...(node.pinned
              ? {
                  pinned: true,
                  pinnedAddress: node.pinnedAddress ?? node.capabilityId ?? "sandbox.pinned",
                }
              : {}),
          });
          cb.onStepUpsert({
            id: `step-${node.id}`,
            nodeId: node.id,
            title: node.title,
            tag: node.pinned
              ? (node.pinnedAddress ?? node.capabilityId ?? "0-LLM PIN")
              : (node.capabilityId ?? node.kind),
            status: "succeeded",
            latencyMs: elapsedMs,
            pinned: node.pinned,
            detail: node.pinned
              ? `0-LLM 固化直连（测试）· 产出 ${items.length} 项（${items.map((x) => x.ratio).join(" / ")}）`
              : `测试产出 ${items.length} 项（${items.map((x) => x.ratio).join(" / ")}）`,
          });

          for (const item of items) {
            const swatch = ART_PALETTES[artIdx % ART_PALETTES.length] ?? {
              palette: ["#161030", "#745ef5", "#58e0d1"] as [string, string, string],
              accent: "#ac98ff",
            };
            artIdx += 1;
            cb.onArtifact({
              id: crypto.randomUUID(),
              nodeId: node.id,
              title: items.length > 1 ? `${node.title} · ${item.label}` : node.title,
              kind:
                node.mediaKind === "video"
                  ? "video"
                  : node.mediaKind === "audio"
                    ? "audio"
                    : node.mediaKind === "model3d"
                      ? "model3d"
                      : "image",
              meta: `${node.capabilityId ?? node.title} · ${item.dimensions}`,
              ratio: item.ratio,
              createdAt: clockNow(),
              palette: swatch.palette,
              accent: swatch.accent,
              variantLabel: items.length > 1 ? item.label : undefined,
              mediaUrl: item.url,
              dimensions: item.dimensions,
              durationSec: item.durationSec,
              fileName: item.fileName,
            });
          }
        }
      }),
    );
  }

  cb.onNodePatch("end", { status: "succeeded", elapsedMs: 6 });
  cb.onStatus("succeeded", "测试预演完成");
}

async function executeSandboxPreview(
  input: {
    prompt: string;
    target: TargetSelection;
    params: Record<string, string>;
    assets: AttachedAsset[];
    slotAssets: FilledSlotAsset[];
    autoWorkflow?: AutoWorkflowConfig;
    forceSingleStep?: boolean;
    llmModel: string;
  },
  cb: ExecutionCallbacks,
  signal: AbortSignal,
): Promise<void> {
  if (
    input.target.type === "auto" &&
    input.autoWorkflow?.enabled &&
    !input.forceSingleStep &&
    looksLikeMultiStepPrompt(input.prompt)
  ) {
    cb.onStatus("planning", "测试预演 · 检测到多步需求，正在规划工作流 DAG…");
    await sleep(360, signal);
    const spec = buildSandboxPlannedSpec(input.prompt);
    const derived = deriveDagDisplay(spec);
    const nodes = derived.nodes.map((n) =>
      n.id === "start" ? { ...n, status: "succeeded" as const, elapsedMs: 6 } : n,
    );
    const workCount = nodes.filter((n) => n.kind !== "start" && n.kind !== "end").length;
    const draft: PlannedWorkflowDraft = {
      spec,
      summary: `已自动拆解为 ${workCount} 步多节点工作流（并行主体生成 + 联动合成）`,
      initialSlots: { prompt: input.prompt.trim() },
      originalPrompt: input.prompt,
      assets: input.assets,
      params: input.params,
      isSandbox: true,
    };

    cb.onDagInit(spec.meta.name, nodes, derived.edges);
    cb.onPlanReady?.(draft);
    cb.onStepUpsert({
      id: "step-plan",
      nodeId: "start",
      title: `已生成 ${workCount} 步工作流 · ${spec.meta.name}`,
      tag: "AUTO WORKFLOW (测试)",
      status: "succeeded",
      latencyMs: 360,
      detail: draft.summary,
    });

    if (input.autoWorkflow.executionMode === "confirm") {
      cb.onStatus("awaiting_confirm", `已规划 ${workCount} 步工作流 · 请确认后执行`);
      return;
    }

    await runSandboxNodes(
      { wfName: spec.meta.name, nodes, edges: derived.edges, llmFieldHints: new Map() },
      input,
      cb,
      signal,
    );
    return;
  }

  const graph = buildSandboxGraph(input.prompt, input.target);
  await runSandboxNodes(graph, input, cb, signal);
}

export function createStudioBridge(): StudioBridge {
  return {
    async execute(input, cb, signal) {
      if (input.demoMode) {
        await executeSandboxPreview(
          {
            prompt: input.prompt,
            target: input.target,
            params: input.params,
            assets: input.assets,
            slotAssets: input.slotAssets,
            autoWorkflow: input.autoWorkflow,
            forceSingleStep: input.forceSingleStep,
            llmModel: input.llm.modelId || "custom-llm",
          },
          cb,
          signal,
        );
        return;
      }

      await executeRealStudioRun(
        {
          prompt: input.prompt,
          target: input.target,
          params: input.params,
          assets: input.assets,
          slotAssets: input.slotAssets,
          autoWorkflow: input.autoWorkflow,
          forceSingleStep: input.forceSingleStep,
          mivo: input.mivo,
          llm: input.llm,
          onMivoGrantRenewed: input.onMivoGrantRenewed,
        },
        cb,
        signal,
      );
    },

    async executePlannedWorkflow(input, cb, signal) {
      if (input.demoMode || input.draft.isSandbox) {
        const derived = deriveDagDisplay(input.draft.spec);
        const nodes = derived.nodes.map((n) => ({ ...n, status: "queued" as const }));
        await runSandboxNodes(
          {
            wfName: input.draft.spec.meta.name || "动态规划工作流",
            nodes,
            edges: derived.edges,
            llmFieldHints: new Map(),
          },
          {
            prompt: input.draft.originalPrompt,
            params: input.draft.params,
            slotAssets: [],
            llmModel: input.llm.modelId || "custom-llm",
          },
          cb,
          signal,
        );
        return;
      }

      await executePlannedRealWorkflow(
        {
          draft: input.draft,
          mivo: input.mivo,
          llm: input.llm,
          onMivoGrantRenewed: input.onMivoGrantRenewed,
        },
        cb,
        signal,
      );
    },

    async revisePlannedWorkflow(input, cb, signal) {
      if (input.demoMode || input.draft.isSandbox) {
        cb.onStatus("planning", "测试预演 · 正在按你的要求微调流程…");
        await sleep(320, signal);
        const addedId = `extra_${Date.now().toString(36).slice(-3)}`;
        const prevEnds = input.draft.spec.edges.filter((e) => e.to === "end").map((e) => e.from);
        const nextSpec: WorkflowSpec = {
          ...input.draft.spec,
          nodes: [
            ...input.draft.spec.nodes.filter((n) => n.id !== "end"),
            {
              id: addedId,
              type: "generate",
              title: /超清|放大/i.test(input.instruction)
                ? "即梦智能超清"
                : /抠图|去背/i.test(input.instruction)
                  ? "智能抠图分层"
                  : `追加节点：${input.instruction.slice(0, 12)}`,
              prompt: input.instruction,
              target: /超清|放大/i.test(input.instruction)
                ? "tool.super-resolution"
                : /抠图|去背/i.test(input.instruction)
                  ? "tool.remove-background"
                  : "image.seedream",
              outputKind: "image",
            },
            { id: "end", type: "end", title: "产物" },
          ],
          edges: [
            ...input.draft.spec.edges.filter((e) => e.to !== "end"),
            ...prevEnds.map((from) => ({ from, to: addedId })),
            { from: addedId, to: "end" },
          ],
        };
        const derived = deriveDagDisplay(nextSpec);
        const nodes = derived.nodes.map((n) =>
          n.id === "start" ? { ...n, status: "succeeded" as const, elapsedMs: 6 } : n,
        );
        const workCount = nodes.filter((n) => n.kind !== "start" && n.kind !== "end").length;
        const nextDraft: PlannedWorkflowDraft = {
          ...input.draft,
          spec: nextSpec,
          summary: `已按「${input.instruction.trim()}」调整流程（现共 ${workCount} 步）`,
        };
        cb.onDagInit(nextSpec.meta.name, nodes, derived.edges);
        cb.onPlanReady?.(nextDraft);
        cb.onStepUpsert({
          id: `step-revise-${Date.now()}`,
          nodeId: "start",
          title: `已微调工作流（${workCount} 步）`,
          tag: "REVISED (测试)",
          status: "succeeded",
          latencyMs: 320,
          detail: nextDraft.summary,
        });
        cb.onStatus("awaiting_confirm", `流程已更新（${workCount} 步）· 请确认后执行`);
        return nextDraft;
      }

      return revisePlannedRealWorkflow(
        {
          draft: input.draft,
          instruction: input.instruction,
          mivo: input.mivo,
          llm: input.llm,
          onMivoGrantRenewed: input.onMivoGrantRenewed,
        },
        cb,
        signal,
      );
    },

    async resumeAfterUnknown(input, cb, signal) {
      if (
        !input.demoMode &&
        input.engineRunId &&
        (input.target.type === "workflow" || input.plannedSpec)
      ) {
        const unknownIds = input.nodes.filter((n) => n.status === "unknown").map((n) => n.id);
        await resumeRealWorkflowRun(
          {
            workflowId:
              input.target.type === "workflow"
                ? input.target.id
                : (input.plannedSpec?.meta.id ?? "auto-workflow"),
            runId: input.engineRunId,
            unknownNodeIds: unknownIds,
            plannedSpec: input.plannedSpec,
            mivo: input.mivo,
            llm: input.llm,
            onMivoGrantRenewed: input.onMivoGrantRenewed,
          },
          cb,
          signal,
        );
        return;
      }

      cb.onStatus("running", "人工放行 · 正在从断点续跑…");
      const pending = input.nodes.filter((n) => n.status === "unknown" || n.status === "queued");
      for (const node of pending) {
        if (node.kind === "start" || node.kind === "end") continue;
        cb.onNodePatch(node.id, { status: "running" });
        cb.onStepUpsert({
          id: `step-${node.id}`,
          nodeId: node.id,
          title: `${node.title} (#resume)`,
          tag: "RESUME",
          status: "running",
        });
        const t0 = performance.now();
        await sleep(520, signal);
        const elapsedMs = Math.round(performance.now() - t0);
        cb.onNodePatch(node.id, { status: "succeeded", elapsedMs });
        cb.onStepUpsert({
          id: `step-${node.id}`,
          nodeId: node.id,
          title: node.title,
          tag: node.capabilityId ?? "OK",
          status: "succeeded",
          latencyMs: elapsedMs,
        });
      }
      cb.onNodePatch("end", { status: "succeeded", elapsedMs: 5 });
      cb.onStatus("succeeded", "断点续跑完成");
    },

    async rerunWithPins(input, cb, signal) {
      if (!input.demoMode) {
        if (input.workflowSpec) {
          await rerunRealWorkflowWithPins(
            {
              spec: input.workflowSpec,
              wfName: input.wfName,
              slots: input.resolvedSlots,
              mivo: input.mivo,
              llm: input.llm,
              onMivoGrantRenewed: input.onMivoGrantRenewed,
            },
            cb,
            signal,
          );
          return;
        }
        if (input.singleStepPin?.pinned) {
          await rerunRealSingleStepReplay(
            {
              pin: input.singleStepPin,
              title: input.wfName,
              mivo: input.mivo,
              llm: input.llm,
              onMivoGrantRenewed: input.onMivoGrantRenewed,
            },
            cb,
            signal,
          );
          return;
        }
        throw new Error("请先固化至少一个已成功的生成节点后再执行 0-LLM 重跑");
      }

      // 测试预演：按当前 Pin 节点模拟 0-LLM 重跑
      const resetNodes: DagDisplayNode[] = input.nodes.map((n) => ({
        ...n,
        status: "queued" as const,
        elapsedMs: undefined,
      }));
      await runSandboxNodes(
        {
          wfName: `${input.wfName} · 0-LLM 重跑`,
          nodes: resetNodes,
          edges: input.edges,
          llmFieldHints: new Map(),
        },
        {
          prompt: input.prompt,
          params: input.params,
          slotAssets: input.slotAssets,
          llmModel: input.llm.modelId || "custom-llm",
        },
        cb,
        signal,
      );
    },
  };
}
