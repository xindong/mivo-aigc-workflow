import type { SlotInputValue, WorkflowRunSnapshot, WorkflowSpec } from "@miragari/aigc-workflow";

export type MediaKind = "image" | "video" | "audio" | "model3d" | "tool" | "llm";

export type ViewPhase = "home" | "theater";

export type TargetSelection =
  | { type: "auto" }
  | { type: "workflow"; id: string }
  | { type: "capability"; id: string };

export type StepStatus = "queued" | "running" | "succeeded" | "cached" | "unknown" | "failed";

export type LiveStatus =
  | "idle"
  | "planning"
  | "awaiting_confirm"
  | "running"
  | "succeeded"
  | "unknown"
  | "failed";

export type AutoWorkflowExecutionMode = "confirm" | "auto";

export interface AutoWorkflowConfig {
  /** 智能路由模式下，检测到多步需求时自动生成 WorkflowSpec DAG */
  enabled: boolean;
  /** 生成工作流后的执行方式：confirm=用户确认/微调后执行；auto=规划完立即自动执行 */
  executionMode: AutoWorkflowExecutionMode;
}

export interface PlannedWorkflowDraft {
  spec: WorkflowSpec;
  summary: string;
  initialSlots: Record<string, SlotInputValue>;
  originalPrompt: string;
  assets: AttachedAsset[];
  params: Record<string, string>;
  /** 测试预演动态规划标记 */
  isSandbox?: boolean;
}

/**
 * Prompt 输入框在不同工作流下的定位：
 * - required：自由创作主角（必须输入描述）
 * - optional：导演补充说明（素材+选项已足够驱动管线，文字可选）
 * - none：纯素材+选项模板（统一输入形态，占位提示免写词）
 */
export type PromptMode = "required" | "optional" | "none";

export interface PresetAssetItem {
  id: string;
  label: string;
  mediaKind: "image" | "audio";
  url: string;
  meta?: string;
}

export interface WorkflowAssetSlot {
  key: string;
  label: string;
  mediaKind: "image" | "audio";
  required?: boolean;
  hint?: string;
  /** 切入该工作流时默认预装的预制素材 ID，降低体验门槛 */
  defaultPresetId?: string;
  presets: PresetAssetItem[];
}

export interface WorkflowOptionDef {
  key: string;
  label: string;
  options: string[];
  defaultValue: string;
  /** 展示名 → 实际注入工作流的值（如下拉项只显示「装备图标」，实际注入一大段描述） */
  valueMap?: Record<string, string>;
  /** 数值型选项用滑块展示（options 仍是离散取值表，保证与下拉互相兼容） */
  slider?: { min: number; max: number; step: number; unit?: string };
}

/** 工作流的自由文本输入项（值与下拉选项共用 quickParams 存储）。 */
export interface WorkflowTextField {
  key: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  multiline?: boolean;
}

export interface FilledSlotAsset {
  slotKey: string;
  slotLabel: string;
  mediaKind: "image" | "audio";
  name: string;
  url: string;
  source: "upload" | "preset" | "mivo";
  presetId?: string;
  /** 来源于 Mivo 资产库时的 24 位 fileId，执行期零重复上传直通 */
  mivoFileId?: string;
  meta?: string;
}

export interface WorkflowPreset {
  id: string;
  name: string;
  tag: string;
  /** 归档来源平台（BytePlus / TapNow / 小云雀 / Lovart） */
  sourcePlatform?: string;
  /** 原始归档模板名 */
  sourceTitle?: string;
  summary?: string;
  promptMode?: PromptMode;
  promptPlaceholder?: string;
  inputSlots?: WorkflowAssetSlot[];
  inputOptions?: WorkflowOptionDef[];
  /** 自由文本输入项（如「游戏类型」「怪物主题」） */
  inputTexts?: WorkflowTextField[];
  /** 列表分组（如 角色 / 图标 / 界面 / 场景…），用于选择器筛选 */
  group?: string;
  /** 真实的 @miragari/aigc-workflow 工作流规范 */
  spec: WorkflowSpec;
  nodes: DagDisplayNode[];
  edges: DagDisplayEdge[];
}

/**
 * 能力的可调参数（由能力的 JSON Schema 自动生成，不再手写选项）：
 * - select：枚举 → 下拉
 * - slider：带范围的整数/小数 → 滑块；范围过大时为 number 数字输入
 * - switch：布尔 → 开关
 * 取值统一以字符串存放在 quickParams 中（开关为 "true"/"false"），只有用户改过的参数才会传给执行。
 */
export type CapabilityParam =
  | {
      kind: "select";
      key: string;
      label: string;
      options: string[];
      defaultValue?: string;
      description?: string;
      primary?: boolean;
    }
  | {
      kind: "slider";
      key: string;
      label: string;
      min: number;
      max: number;
      step: number;
      defaultValue?: number;
      unit?: string;
      description?: string;
      primary?: boolean;
    }
  | {
      /** 范围很大的数值（如面数 500~2,000,000）：数字输入框，超出范围时夹取 */
      kind: "number";
      key: string;
      label: string;
      min: number;
      max: number;
      defaultValue?: number;
      description?: string;
      primary?: boolean;
    }
  | {
      kind: "switch";
      key: string;
      label: string;
      defaultValue: boolean;
      description?: string;
      primary?: boolean;
    };

export interface CapabilityPreset {
  id: string;
  name: string;
  mediaKind: MediaKind;
  summary: string;
  params: CapabilityParam[];
}

export interface SingleStepPinState {
  address: string;
  input: Record<string, unknown>;
  pinned: boolean;
  summary?: string;
}

export interface WorkflowRunContext {
  spec: WorkflowSpec;
  slots?: Record<string, SlotInputValue | undefined>;
  snapshot?: WorkflowRunSnapshot;
}

export interface DagDisplayNode {
  id: string;
  kind: "start" | "llm" | "generate" | "end";
  title: string;
  capabilityId?: string;
  mediaKind?: MediaKind;
  pinned?: boolean;
  /** 已固化节点锁定的能力地址（含场景，如 image.nano-banana#imagine） */
  pinnedAddress?: string;
  /** 是否已有成功编译快照（或已预固化），可点击图钉切换固化 */
  pinnable?: boolean;
  col: number;
  status: StepStatus;
  elapsedMs?: number;
}

export interface DagDisplayEdge {
  id: string;
  from: string;
  to: string;
}

export type StepSubEventStage =
  | "route"
  | "compile"
  | "repair"
  | "submit"
  | "poll"
  | "llm"
  | "output"
  | "error"
  | "info";

export interface StepSubEvent {
  ts: string;
  stage: StepSubEventStage;
  message: string;
  durationMs?: number;
}

export interface StepInspectDetails {
  /** 最终路由或固化的能力地址（如 image.seedream / image.novelai） */
  address?: string;
  /** 上游或 async-exec 任务 ID */
  taskId?: string;
  /** 脱敏/截断超长 Base64 后的编译入参 */
  compiledInput?: Record<string, unknown>;
  /** LLM 节点输出的结构化字段或文本 */
  llmOutput?: Record<string, unknown> | string;
  /** 节点错误详情 */
  error?: {
    code?: string;
    httpStatus?: number;
    message: string;
    hint?: string;
  };
  /** 产物数量 */
  artifactCount?: number;
}

export interface TheaterStep {
  id: string;
  nodeId: string;
  title: string;
  tag: string;
  status: StepStatus;
  detail?: string;
  latencyMs?: number;
  pinned?: boolean;
  /** 该节点的全过程子事件流（自动累积不丢帧） */
  events?: StepSubEvent[];
  /** 可展开查看的结构化详情（能力地址、taskId、编译参数、LLM 输出、错误原文等） */
  inspect?: StepInspectDetails;
}

export interface AttachedAsset {
  id: string;
  name: string;
  previewUrl: string;
  source?: "upload" | "mivo";
  mivoFileId?: string;
}

export interface NodeTextOutput {
  title: string;
  model: string;
  content: string;
  createdAt: string;
}

export interface ArtifactOutput {
  id: string;
  nodeId: string;
  title: string;
  kind: "image" | "video" | "audio" | "model3d";
  meta: string;
  ratio: string;
  createdAt: string;
  palette: [string, string, string];
  accent: string;
  variantLabel?: string;
  /** 真实本地/远端媒体 URL（图片/视频/音频）；缺失或加载失败时自动降级到程序化视觉 */
  mediaUrl?: string;
  /** 像素分辨率或格式规格，如 2194×918 / 496×864 / 1.1MB GLB */
  dimensions?: string;
  /** 音视频时长（秒） */
  durationSec?: number;
  /** 3D 模型或音轨文件名 */
  fileName?: string;
}

export interface StudioTask {
  id: string;
  prompt: string;
  /** 无手写 Prompt 时根据工作流/选项生成的展示摘要 */
  displayTitle: string;
  target: TargetSelection;
  targetLabel: string;
  params: Record<string, string>;
  /** 本轮填入的具名素材槽位快照 */
  slotAssets: FilledSlotAsset[];
  assets: AttachedAsset[];
  createdAt: string;
  startedAt: number;
  finishedAt?: number;
  liveStatus: LiveStatus;
  liveTitle: string;
  dagName: string;
  dagNodes: DagDisplayNode[];
  dagEdges: DagDisplayEdge[];
  steps: TheaterStep[];
  outputs: ArtifactOutput[];
  nodeTextOutputs: Record<string, NodeTextOutput>;
  /** 真实执行模式下的工作流 runId（用于 unknown 熔断人工放行续跑） */
  engineRunId?: string;
  /** 工作流最新 WorkflowSpec（含用户一键 Pin / Unpin 后的 pinned 节点配置） */
  workflowSpec?: WorkflowSpec;
  /** 最近一次工作流运行的完整快照（用于 templatizePinnedNode 一键固化） */
  runSnapshot?: WorkflowRunSnapshot;
  /** 本轮工作流执行时解析的槽位输入（用于一键 0-LLM 重跑） */
  resolvedSlots?: Record<string, SlotInputValue | undefined>;
  /** 单步智能路由/单能力运行成功后的编译产物与 Pin 状态（用于 0-LLM router.replay 重跑） */
  singleStepPin?: SingleStepPinState;
  /** 标记本任务是通过「一键 Pin / 0-LLM 重跑」发起 */
  isPinnedRerun?: boolean;
  /** 智能路由动态规划出的待确认/已确认工作流草稿 */
  plannedWorkflow?: PlannedWorkflowDraft;
  /** 正在对话微调当前动态工作流 */
  revisingPlan?: boolean;
  /** 当前在右侧舞台聚焦查看的节点 ID；null 表示查看整体结果 */
  inspectedNodeId: string | null;
  /** 多结果场景下当前选中的产物 ID */
  activeArtifactId: string | null;
}

export interface MivoAppTicket {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  refreshExpiresAt: number;
}

export interface MivoAppKey {
  apiKey: string;
  expiresAt: number;
  renewAfter: number;
}

export interface MivoConnectionConfig {
  /** Mivo 服务 Origin（默认 https://aigc.xindong.com） */
  origin: string;
  /** 可选手动覆盖的 API Base URL（留空时自动派生为 ${origin}/api/v1） */
  baseUrl: string;
  /** 当前有效的 Mivo API Key（一键登录后自动签发并静默续签） */
  apiKey: string;
  /** 一键登录自动续签票据 */
  ticket?: MivoAppTicket;
  /** 一键登录签发的 Key 元数据（含自动续签时间窗） */
  key?: MivoAppKey;
  /** 是否对 Mivo 站内产物调用 /file/signUrl/{fileId} 签名以便浏览器预览 */
  signOutputUrls: boolean;
}

export interface LlmConnectionConfig {
  /** OpenAI-compatible Base URL（如 https://api.openai.com/v1） */
  baseUrl: string;
  /** LLM API Key */
  apiKey: string;
  /** 模型 ID（如 gpt-4.1-mini / gemini-2.5-flash / deepseek-chat） */
  modelId: string;
}

export interface StudioSettings {
  demoMode: boolean;
  autoWorkflow: AutoWorkflowConfig;
  mivo: MivoConnectionConfig;
  llm: LlmConnectionConfig;
}
