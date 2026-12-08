export type MediaKind = "image" | "video" | "audio" | "model3d" | "llm";

export type ViewPhase = "home" | "theater";

export type TargetSelection =
  | { type: "auto" }
  | { type: "workflow"; id: string }
  | { type: "capability"; id: string };

export type StepStatus = "queued" | "running" | "succeeded" | "cached" | "unknown" | "failed";

export type LiveStatus = "idle" | "planning" | "running" | "succeeded" | "unknown" | "failed";

/**
 * Prompt 输入框在不同工作流下的定位：
 * - required：自由创作主角（必须输入描述）
 * - optional：导演补充说明（素材+选项已足够驱动管线，文字可选）
 * - none：纯素材+选项模板（自动收起输入框，零 Prompt 一键运行）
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
}

export interface FilledSlotAsset {
  slotKey: string;
  slotLabel: string;
  mediaKind: "image" | "audio";
  name: string;
  url: string;
  source: "upload" | "preset";
  presetId?: string;
  meta?: string;
}

export interface WorkflowPreset {
  id: string;
  name: string;
  tag: string;
  summary?: string;
  promptMode?: PromptMode;
  promptPlaceholder?: string;
  inputSlots?: WorkflowAssetSlot[];
  inputOptions?: WorkflowOptionDef[];
  requiredProviders: string[];
  nodes: DagDisplayNode[];
  edges: DagDisplayEdge[];
}

export interface CapabilityPreset {
  id: string;
  name: string;
  providerId: string;
  mediaKind: MediaKind;
  scenarios: string[];
  corsDirect: boolean;
  quickParams: Array<{ key: string; label: string; options: string[]; defaultValue: string }>;
}

export interface DagDisplayNode {
  id: string;
  kind: "start" | "llm" | "generate" | "end";
  title: string;
  capabilityId?: string;
  mediaKind?: MediaKind;
  pinned?: boolean;
  col: number;
  status: StepStatus;
  elapsedMs?: number;
}

export interface DagDisplayEdge {
  id: string;
  from: string;
  to: string;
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
}

export interface AttachedAsset {
  id: string;
  name: string;
  previewUrl: string;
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
  /** 当前在右侧舞台聚焦查看的节点 ID；null 表示查看整体结果 */
  inspectedNodeId: string | null;
  /** 多结果场景下当前选中的产物 ID */
  activeArtifactId: string | null;
}

export interface ProviderConfig {
  id: string;
  name: string;
  envKey: string;
  apiKey: string;
  baseUrl: string;
  defaultBaseUrl: string;
  corsDirect: boolean;
}
