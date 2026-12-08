import { AudioLines, Box, Film, Image as ImageIcon, Sparkles, Wand2 } from "lucide-react";
import type { MediaKind } from "./studio-types";

export const KIND_META: Record<MediaKind, { label: string; tint: string; Icon: typeof ImageIcon }> =
  {
    image: { label: "图片", tint: "from-[#ffbe72] to-[#ff8f6b]", Icon: ImageIcon },
    video: { label: "视频", tint: "from-[#745ef5] to-[#ac98ff]", Icon: Film },
    audio: { label: "声音", tint: "from-[#58e0d1] to-[#6fd39a]", Icon: AudioLines },
    model3d: { label: "3D", tint: "from-[#ac98ff] to-[#58e0d1]", Icon: Box },
    tool: { label: "工具", tint: "from-[#6fd39a] to-[#58e0d1]", Icon: Wand2 },
    llm: { label: "文本", tint: "from-[#5f48e0] to-[#745ef5]", Icon: Sparkles },
  };
