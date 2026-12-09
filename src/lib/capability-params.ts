import type { CapabilityDef } from "@miragari/async-exec/core";
import type { CapabilityParam } from "./studio-types";

/**
 * 从能力的 JSON Schema 自动派生界面参数控件，保证选项/范围与 mivo-server 公开协议一致，
 * 不再在前端手写（手写版本曾把 Seedance 2.5 的 30 秒时长限制成 5/8/10）。
 */

type SchemaProp = {
  type?: string;
  enum?: unknown[];
  default?: unknown;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  multipleOf?: number;
  description?: string;
  items?: unknown;
};

/** 不作为「参数」展示的字段：宿主注入、素材/文本输入、凭据、内部引用。 */
const SKIP_KEYS = new Set([
  "chatSessionId",
  "prompt",
  "negative_prompt",
  "negativePrompt",
  "credentialSource",
  "omni_reference_task_type",
  "draft_message_id",
  "seed",
  "model_seed",
  "texture_seed",
  "action_id",
  "isStaticCamera",
  "halfWholeBodyCheck",
  // 由智能路由/拼参根据素材与意图自动决定的内部字段
  "action",
  "provider",
  "operation",
  "taskType",
  "generation_source",
  "texture_source",
]);

/** 字段 → 中文名。未收录的字段回退为协议描述的首句或字段名。 */
const LABELS: Record<string, string> = {
  videoRatio: "画幅",
  imgRatio: "画幅",
  ratio: "画幅",
  resolution: "清晰度",
  duration: "时长",
  quality: "画质",
  size: "尺寸",
  n: "数量",
  audio: "音频",
  watermark: "水印",
  output_format: "输出格式",
  fileformat: "格式",
  version: "模型版本",
  draft: "草稿预览",
  steps: "步数",
  scale: "引导强度",
  strength: "重绘强度",
  noise: "噪声",
  qualityToggle: "质量增强",
  varietyPlus: "多样性增强",
  ratioLocked: "锁定比例",
  transparentBackground: "透明背景",
  width: "宽度",
  height: "高度",
  enableSearch: "联网搜索",
  outputType: "输出类型",
  thinking_mode: "思考模式",
  prompt_extend: "提示词扩写",
  prompt_upsampling: "提示词增强",
  safety_tolerance: "安全容忍度",
  output_compression: "压缩率",
  frame_count: "帧数",
  frame_duration_ms: "帧时长",
  faceCount: "面数",
  face_limit: "面数上限",
  quad: "四边面",
  hd_texture: "高清贴图",
  texture_delight: "贴图去光照",
  preview_render: "预览渲染",
  is_micro: "微缩模式",
  enable_texture: "生成贴图",
  enable_pbr: "PBR 材质",
  target_polycount: "目标面数",
  remove_lighting: "移除光照",
  texture: "贴图",
  pbr: "PBR 材质",
  generate_parts: "分件生成",
  smart_low_poly: "智能低模",
  delight: "去光照",
  smart_uv: "智能 UV",
  bake: "烘焙",
  export_uv: "导出 UV",
  auto_size: "自动尺寸",
  enable_image_autofix: "图片自动修复",
  geometry_quality: "几何精度",
  generateType: "材质",
  texture_resolution: "贴图分辨率",
  subdivisionlevel: "细分级别",
  resize_value: "缩放",
  height_meters: "身高",
  multi_shot: "多镜头",
  check_image: "图片检查",
  use_ref_img_bg: "沿用参考图背景",
  pe_fast_mode: "快速模式",
  handCapture: "手部捕捉",
  faceCapture: "面部捕捉",
  standPose: "站立姿态",
  frameRate: "帧率",
  physicType: "物理类型",
  physicTimes: "物理迭代",
  poseType: "姿态类型",
  baseModel: "基础模型",
  loop: "循环",
  smartPrompt: "智能提示词",
  promptInfluence: "提示词影响力",
  customMode: "自定义模式",
  instrumental: "纯音乐",
  styleWeight: "风格权重",
  weirdnessConstraint: "怪异度",
  audioWeight: "音频权重",
  variety: "多样性",
  speechRate: "语速",
  loudnessRate: "音量",
  pitchRate: "音调",
  sampleRate: "采样率",
  enableSubtitle: "生成字幕",
  guidanceScale: "引导强度",
  loudness: "响度",
  raw: "Raw 模式",
  smarted: "智能增强",
  mjEdit: "编辑模式",
  animate_in_place: "原地动画",
  export_with_geometry: "导出含几何",
  layer_decomposition: "图层拆分",
};

const UNITS: Record<string, string> = {
  duration: "秒",
  height_meters: "米",
  frame_duration_ms: "ms",
  speechRate: "%",
  loudnessRate: "%",
  pitchRate: "半音",
  output_compression: "%",
  frameRate: "fps",
};

/** 公开协议里没有、但服务端实际校验的下限（来自 facade 的 validate_request）。 */
const RANGE_OVERRIDES: Record<string, { min?: number; max?: number }> = {
  "video.seedance-2.0.duration": { min: 4 },
  "video.seedance-2.5.duration": { min: 4 },
  "video.seedance-2.5-flash.duration": { min: 4 },
};

/** 展示顺序：越靠前越常用；前几项会直接放在输入框底部，其余收进「更多参数」。 */
const PRIORITY = [
  "videoRatio",
  "imgRatio",
  "ratio",
  "resolution",
  "duration",
  "quality",
  "size",
  "n",
  "version",
  "audio",
  "output_format",
  "fileformat",
];

function labelFor(capId: string, key: string, prop: SchemaProp): string {
  if (key === "n" && capId.startsWith("audio.")) return "变体数";
  const known = LABELS[key];
  if (known) return known;
  const first = (prop.description ?? "").split(/[；。;，,(（]/)[0]?.trim() ?? "";
  if (first && first.length <= 10 && /[一-鿿]/.test(first)) return first;
  return key.replace(/[_-]+/g, " ");
}

function numberStep(prop: SchemaProp, min: number, max: number): number {
  if (prop.multipleOf && prop.multipleOf > 0) return prop.multipleOf;
  if (prop.type === "integer") return 1;
  const raw = (max - min) / 100;
  const pow = 10 ** Math.floor(Math.log10(raw || 1));
  return Math.max(pow, 0.01);
}

export function deriveCapabilityParams(cap: CapabilityDef): CapabilityParam[] {
  const props = (cap.input as { properties?: Record<string, SchemaProp> } | undefined)?.properties;
  if (!props) return [];
  const out: CapabilityParam[] = [];

  for (const [key, prop] of Object.entries(props)) {
    if (SKIP_KEYS.has(key) || key.endsWith("_message_id")) continue;
    const label = labelFor(cap.id, key, prop);
    const description = prop.description;
    const primary = PRIORITY.indexOf(key) >= 0 && PRIORITY.indexOf(key) < 5;

    if (prop.type === "boolean") {
      out.push({
        kind: "switch",
        key,
        label,
        defaultValue: prop.default === true,
        ...(description ? { description } : {}),
        ...(primary ? { primary } : {}),
      });
      continue;
    }

    // 连续整数枚举（如出图张数 1…30）用滑块比 30 项下拉好用
    if (
      Array.isArray(prop.enum) &&
      prop.enum.length > 6 &&
      prop.enum.every(
        (v, i, arr) =>
          Number.isInteger(v) && (i === 0 || (v as number) === (arr[i - 1] as number) + 1),
      )
    ) {
      const nums = prop.enum as number[];
      const def =
        typeof prop.default === "number" && nums.includes(prop.default) ? prop.default : undefined;
      out.push({
        kind: "slider",
        key,
        label,
        min: nums[0] as number,
        max: nums[nums.length - 1] as number,
        step: 1,
        ...(def !== undefined ? { defaultValue: def } : {}),
        ...(description ? { description } : {}),
        ...(primary ? { primary } : {}),
      });
      continue;
    }

    if (Array.isArray(prop.enum) && prop.enum.length >= 2) {
      const options = prop.enum.map((v) => String(v));
      const def =
        prop.default === undefined || prop.default === null ? undefined : String(prop.default);
      out.push({
        kind: "select",
        key,
        label,
        options,
        ...(def !== undefined && options.includes(def) ? { defaultValue: def } : {}),
        ...(description ? { description } : {}),
        ...(primary ? { primary } : {}),
      });
      continue;
    }

    if ((prop.type === "integer" || prop.type === "number") && !prop.enum) {
      const override = RANGE_OVERRIDES[`${cap.id}.${key}`];
      const min = override?.min ?? prop.minimum;
      const max = override?.max ?? prop.maximum;
      if (min === undefined || max === undefined || max <= min) continue;
      const step = numberStep(prop, min, max);
      // 范围过大（如面数 50 万档）的滑块无法精确操作，交给「更多参数」里的数字输入
      if ((max - min) / step > 2000) continue;
      const def =
        typeof prop.default === "number" && prop.default >= min ? prop.default : undefined;
      out.push({
        kind: "slider",
        key,
        label,
        min,
        max,
        step,
        ...(def !== undefined ? { defaultValue: def } : {}),
        ...(UNITS[key] ? { unit: UNITS[key] } : {}),
        ...(description ? { description } : {}),
        ...(primary ? { primary } : {}),
      });
    }
  }

  const rank = (p: CapabilityParam) => {
    const i = PRIORITY.indexOf(p.key);
    return i < 0 ? 100 : i;
  };
  return out
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i)
    .map((x) => x.p);
}
