import { capabilities as MIVO_CAPABILITIES } from "@/mivo";
import type { CapabilityPreset, MediaKind } from "./studio-types";

export { MIVO_CAPABILITIES };

/**
 * 全部 16 项真实 Mivo 平台能力（与 @miragari/mivo-capabilities 1:1 对齐）。
 * 单模型直连或智能路由时均调用真实 x-mivo driver。
 */
export const CAPABILITY_PRESETS: CapabilityPreset[] = [
  // ── 生图（7 项）──
  {
    id: "image.seedream",
    name: "Seedream 5.5",
    mediaKind: "image",
    summary: "字节豆包旗舰生图，写实质感与中文海报排版出色，支持多图参考与 4K",
    scenarios: ["t2i", "i2i", "multi-ref"],
    quickParams: [
      {
        key: "imgRatio",
        label: "画幅",
        options: ["16:9", "9:16", "1:1", "4:3", "3:4"],
        defaultValue: "16:9",
      },
      { key: "resolution", label: "清晰度", options: ["1K", "2K", "4K"], defaultValue: "2K" },
    ],
  },
  {
    id: "image.nano-banana",
    name: "Nano Banana (Gemini 3)",
    mediaKind: "image",
    summary: "Google Gemini 3 图像模型，指令遵循、局部改图与多图人物一致性极强",
    scenarios: ["generate", "edit", "inpaint"],
    quickParams: [
      {
        key: "imgRatio",
        label: "画幅",
        options: ["16:9", "9:16", "1:1", "3:4", "4:3"],
        defaultValue: "16:9",
      },
      { key: "resolution", label: "清晰度", options: ["1K", "2K", "4K"], defaultValue: "2K" },
    ],
  },
  {
    id: "image.gpt",
    name: "GPT Image 2.6",
    mediaKind: "image",
    summary: "OpenAI GPT Image 旗舰，支持透明背景、高保真文字与商业设计版面",
    scenarios: ["generate", "edit", "transparent"],
    quickParams: [
      {
        key: "imgRatio",
        label: "画幅",
        options: ["1:1", "16:9", "3:2", "2:3"],
        defaultValue: "1:1",
      },
      { key: "quality", label: "画质", options: ["medium", "high", "xhigh"], defaultValue: "high" },
    ],
  },
  {
    id: "image.novelai",
    name: "NovelAI 4.5 / 5",
    mediaKind: "image",
    summary: "二次元与日系漫画插画主力，支持角色定位、精准参考图与透明背景",
    scenarios: ["anime", "character", "illustration"],
    quickParams: [
      {
        key: "imgRatio",
        label: "画幅",
        options: ["3:4", "2:3", "1:1", "16:9"],
        defaultValue: "3:4",
      },
      { key: "resolution", label: "档位", options: ["normal", "large"], defaultValue: "large" },
    ],
  },
  {
    id: "image.qwen-3.0-pro",
    name: "Qwen Image 3.0 Pro",
    mediaKind: "image",
    summary: "阿里通义万相 Pro，中文海报字体渲染、电商详情图与东方美学稳健",
    scenarios: ["t2i", "poster", "typography"],
    quickParams: [
      {
        key: "imgRatio",
        label: "画幅",
        options: ["9:16", "3:4", "16:9", "1:1"],
        defaultValue: "3:4",
      },
    ],
  },
  {
    id: "image.qwen-wan2.7",
    name: "Qwen Wan 2.7",
    mediaKind: "image",
    summary: "通义万相 2.7，支持思考模式与批量出图，适合概念探索与视觉延展",
    scenarios: ["t2i", "i2i", "thinking"],
    quickParams: [
      {
        key: "imgRatio",
        label: "画幅",
        options: ["16:9", "1:1", "9:16", "4:3"],
        defaultValue: "16:9",
      },
      { key: "n", label: "张数", options: ["1", "2", "4"], defaultValue: "1" },
    ],
  },
  {
    id: "image.seedream-layer-separation",
    name: "Seedream 图层拆分",
    mediaKind: "image",
    summary: "将单张视觉图自动拆分为独立透明前景、主体、背景图层，方便二次设计",
    scenarios: ["layer-decomposition", "rgba"],
    quickParams: [
      { key: "size", label: "分辨率", options: ["auto", "1K", "1.5K", "2K"], defaultValue: "2K" },
    ],
  },

  // ── 生视频（4 项）──
  {
    id: "video.seedance-2.5",
    name: "Seedance 2.5",
    mediaKind: "video",
    summary: "旗舰音画同出视频模型，支持首尾帧控制、多图全能参考与原生音效",
    scenarios: ["t2v", "i2v", "flf2v", "omni"],
    quickParams: [
      {
        key: "videoRatio",
        label: "画幅",
        options: ["16:9", "9:16", "1:1", "21:9"],
        defaultValue: "16:9",
      },
      { key: "duration", label: "时长", options: ["5", "8", "10"], defaultValue: "5" },
      { key: "resolution", label: "清晰度", options: ["720P", "1080P"], defaultValue: "1080P" },
    ],
  },
  {
    id: "video.seedance-2.5-flash",
    name: "Seedance 2.5 Flash",
    mediaKind: "video",
    summary: "高速低延迟版 Seedance，适合电商快节奏短片与多版本批量试拍",
    scenarios: ["t2v", "i2v", "fast"],
    quickParams: [
      { key: "videoRatio", label: "画幅", options: ["9:16", "16:9", "1:1"], defaultValue: "9:16" },
      { key: "duration", label: "时长", options: ["5", "8"], defaultValue: "5" },
    ],
  },
  {
    id: "video.kling-4.0",
    name: "Kling 4.0",
    mediaKind: "video",
    summary: "可灵 4.0 电影级运镜，支持首尾/中间关键帧、元素锁定与高动态表演",
    scenarios: ["omni", "keyframes", "cinema"],
    quickParams: [
      {
        key: "videoRatio",
        label: "画幅",
        options: ["16:9", "9:16", "21:9", "1:1"],
        defaultValue: "16:9",
      },
      { key: "duration", label: "时长", options: ["5", "10"], defaultValue: "5" },
    ],
  },
  {
    id: "video.minimax-h3",
    name: "MiniMax H3",
    mediaKind: "video",
    summary: "海螺 H3 视频引擎，动漫/人物动作自然细腻，支持 2K 分辨率与音频驱动",
    scenarios: ["i2v", "flf2v", "anime-motion"],
    quickParams: [
      { key: "videoRatio", label: "画幅", options: ["16:9", "9:16", "1:1"], defaultValue: "16:9" },
      { key: "duration", label: "时长", options: ["6", "10"], defaultValue: "6" },
    ],
  },

  // ── 3D 建模（3 项）──
  {
    id: "model3d.tripo",
    name: "Tripo 3D",
    mediaKind: "model3d",
    summary: "高精度图生/文生 3D PBR 网格，支持四视图纹理、智能减面与分件",
    scenarios: ["img2mesh", "text2mesh", "pbr"],
    quickParams: [
      { key: "generateType", label: "材质", options: ["PBR", "WHITE"], defaultValue: "PBR" },
      {
        key: "geometry_quality",
        label: "精度",
        options: ["detailed", "standard"],
        defaultValue: "detailed",
      },
    ],
  },
  {
    id: "model3d.meshy",
    name: "Meshy 7",
    mediaKind: "model3d",
    summary: "全能 3D 资产管线，支持 A/T-pose 角色生成、4K PBR 贴图与四边面重拓扑",
    scenarios: ["generate", "retexture", "remesh"],
    quickParams: [
      {
        key: "fileformat",
        label: "格式",
        options: ["glb", "fbx", "obj", "usdz"],
        defaultValue: "glb",
      },
      { key: "texture_resolution", label: "贴图", options: ["2k", "4k"], defaultValue: "4k" },
    ],
  },
  {
    id: "model3d.seed3d-2.0",
    name: "Seed3D 2.0",
    mediaKind: "model3d",
    summary: "字节 Seed3D 2.0 单图快速重建，商品与静物立体几何还原干净",
    scenarios: ["img2mesh", "product3d"],
    quickParams: [
      { key: "fileformat", label: "格式", options: ["glb", "obj", "usdz"], defaultValue: "glb" },
      {
        key: "subdivisionlevel",
        label: "细分",
        options: ["low", "medium", "high"],
        defaultValue: "high",
      },
    ],
  },

  // ── 图片后期工具（2 项）──
  {
    id: "tool.remove-background",
    name: "智能抠图去背景",
    mediaKind: "tool",
    summary: "高精度发丝与透明物体边缘抠图，输出纯净透明底 PNG 供下游合成",
    scenarios: ["cutout", "transparent"],
    quickParams: [],
  },
  {
    id: "tool.super-resolution",
    name: "4K / 8K 超清放大",
    mediaKind: "tool",
    summary: "保留画面结构的高清纹理增强与 4K/8K 放大精修",
    scenarios: ["upscale", "4k", "8k"],
    quickParams: [{ key: "resolution", label: "目标", options: ["4k", "8k"], defaultValue: "4k" }],
  },
];

export function mediaKindForCapabilityId(capId?: string): MediaKind {
  if (!capId) return "image";
  if (capId.startsWith("video.")) return "video";
  if (capId.startsWith("model3d.")) return "model3d";
  if (capId.startsWith("audio.")) return "audio";
  if (capId.startsWith("tool.")) return "tool";
  return "image";
}
