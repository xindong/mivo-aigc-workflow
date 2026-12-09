import { capabilities as ALL_MIVO_CAPABILITIES } from "@/mivo";
import { deriveCapabilityParams } from "./capability-params";
import { ENABLED_MIVO_CAPABILITY_IDS } from "./feature-flags";
import { CAPABILITY_META } from "./mivo-capability-meta";
import type { CapabilityPreset, MediaKind } from "./studio-types";

/** 对外开放的能力（白名单过滤后）；被屏蔽的能力不进入选择器、智能路由与工作流校验。 */
export const MIVO_CAPABILITIES = ALL_MIVO_CAPABILITIES.filter((c) =>
  ENABLED_MIVO_CAPABILITY_IDS.has(c.id),
);

/**
 * 全部真实 Mivo 平台能力（与 mivo-server 公开能力 Catalog 一致，不含事件类）。
 * 名称/摘要来自 CAPABILITY_META，参数控件由能力 JSON Schema 自动派生（见 capability-params.ts）。
 */
/** 列表顺序：先按媒介（图→视频→声音→3D→工具），同媒介内先放主力能力，其余按 id。 */
const KIND_ORDER: MediaKind[] = ["image", "video", "audio", "model3d", "tool", "llm"];
const FEATURED_ORDER = [
  "image.seedream",
  "image.nano-banana",
  "image.gpt",
  "image.novelai",
  "image.seedream-layer-separation",
  "video.seedance-2.5",
  "video.seedance-2.5-flash",
  "video.kling-4.0",
  "video.minimax-h3",
  "model3d.tripo",
  "model3d.meshy",
  "model3d.seed3d-2.0",
  "tool.remove-background",
  "tool.super-resolution",
];

function presetOrder(id: string): [number, number, string] {
  const kind = KIND_ORDER.indexOf(mediaKindForCapabilityId(id));
  const featured = FEATURED_ORDER.indexOf(id);
  return [kind, featured < 0 ? 999 : featured, id];
}

export const CAPABILITY_PRESETS: CapabilityPreset[] = [...MIVO_CAPABILITIES]
  .sort((a, b) => {
    const [ka, fa, ia] = presetOrder(a.id);
    const [kb, fb, ib] = presetOrder(b.id);
    return ka - kb || fa - fb || ia.localeCompare(ib);
  })
  .map((cap) => {
    const meta = CAPABILITY_META[cap.id];
    return {
      id: cap.id,
      name: meta?.name ?? cap.id,
      mediaKind: mediaKindForCapabilityId(cap.id),
      summary: meta?.summary ?? cap.description ?? "",
      params: deriveCapabilityParams(cap),
    };
  });

export function mediaKindForCapabilityId(capId?: string): MediaKind {
  if (!capId) return "image";
  if (capId.startsWith("video.")) return "video";
  if (capId.startsWith("model3d.")) return "model3d";
  if (capId.startsWith("audio.")) return "audio";
  if (capId.startsWith("tool.")) return "tool";
  return "image";
}
