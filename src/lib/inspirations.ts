import type { ArtStyle } from "@/components/fx/GenerativeArt";
import type { TargetSelection } from "./studio-types";

export interface Inspiration {
  id: string;
  title: string;
  prompt: string;
  author: string;
  likes: string;
  kind: "image" | "video" | "audio" | "model3d";
  style: ArtStyle;
  palette: [string, string, string];
  accent: string;
  ratio: "portrait" | "landscape" | "square";
  target: TargetSelection;
}

export const INSPIRATIONS: Inspiration[] = [
  {
    id: "ins-1",
    title: "沙丘落日",
    prompt: "无垠沙丘上的巨大落日，电影宽银幕，金橙色逆光，极简构图",
    author: "@nomad",
    likes: "12.4k",
    kind: "image",
    style: "dune",
    palette: ["#3a1a12", "#c0522c", "#ffc27a"],
    accent: "#ffe1a1",
    ratio: "landscape",
    target: { type: "capability", id: "image.seedream-5-5" },
  },
  {
    id: "ins-2",
    title: "霓虹星环",
    prompt: "宇宙中缓缓旋转的霓虹星环，紫色星云，慢速推镜 5 秒",
    author: "@orbit.lab",
    likes: "8.9k",
    kind: "video",
    style: "orbit",
    palette: ["#0c0a24", "#2d1b69", "#8d6bff"],
    accent: "#ff7ad9",
    ratio: "portrait",
    target: { type: "capability", id: "video.seedance-2-5" },
  },
  {
    id: "ins-3",
    title: "深海潮汐声景",
    prompt: "深海潮汐与远处鲸鸣的环境声景，安静、辽阔、带混响",
    author: "@tidal",
    likes: "5.1k",
    kind: "audio",
    style: "tide",
    palette: ["#04202b", "#0f5d6e", "#5fd3c6"],
    accent: "#c7fff3",
    ratio: "square",
    target: { type: "capability", id: "audio.elevenlabs-v4" },
  },
  {
    id: "ins-4",
    title: "棱镜香水",
    prompt: "琥珀玻璃香水瓶置身光影折射线中，瑞士平面构图，极简留白",
    author: "@atelier",
    likes: "21.7k",
    kind: "image",
    style: "prism",
    palette: ["#2a1530", "#c04a7a", "#ffb4a2"],
    accent: "#fff1c9",
    ratio: "portrait",
    target: { type: "capability", id: "image.seedream-5-5" },
  },
  {
    id: "ins-5",
    title: "樱花雾都",
    prompt: "晨雾中的京都枯山水庭院，樱花飘落，35mm 建筑摄影，双模型对比",
    author: "@kyoto",
    likes: "15.3k",
    kind: "image",
    style: "bloom",
    palette: ["#f3d9dc", "#e79bb0", "#8a6fd1"],
    accent: "#fff3f6",
    ratio: "landscape",
    target: { type: "workflow", id: "wf.dual-ab" },
  },
  {
    id: "ins-6",
    title: "陶土小鹿",
    prompt: "手作陶土质感的小鹿 3D 模型，柔和釉面，可直接导出 GLB",
    author: "@clayday",
    likes: "3.8k",
    kind: "model3d",
    style: "bloom",
    palette: ["#3b2a20", "#a8714d", "#f0c9a0"],
    accent: "#ffe3c2",
    ratio: "square",
    target: { type: "capability", id: "model3d.tripo-v3-5" },
  },
  {
    id: "ins-7",
    title: "钛金耳机广告",
    prompt: "为极简钛金属降噪耳机先生成冷调影棚首帧，再制作 5 秒克制推镜短片",
    author: "@studio.k",
    likes: "9.6k",
    kind: "video",
    style: "prism",
    palette: ["#0f1418", "#3b4a57", "#b9c7d3"],
    accent: "#9fe7ff",
    ratio: "landscape",
    target: { type: "workflow", id: "wf.product-spot" },
  },
  {
    id: "ins-8",
    title: "极光湖面",
    prompt: "北欧极光倒映在静谧湖面，长曝光，绿色与洋红交织",
    author: "@aurora",
    likes: "18.2k",
    kind: "image",
    style: "tide",
    palette: ["#061a1a", "#0e6b5a", "#7affc8"],
    accent: "#ff8de1",
    ratio: "portrait",
    target: { type: "auto" },
  },
  {
    id: "ins-9",
    title: "雨夜书店",
    prompt: "雨夜独立书店窗边手冲咖啡，生成电影氛围图并配环境雨声",
    author: "@rainyday",
    likes: "11.0k",
    kind: "audio",
    style: "bloom",
    palette: ["#14100c", "#5c3b23", "#e0a96d"],
    accent: "#ffd08a",
    ratio: "landscape",
    target: { type: "workflow", id: "wf.audio-visual" },
  },
  {
    id: "ins-10",
    title: "柠檬汽水星球",
    prompt: "漂浮在薄荷色天空里的柠檬汽水星球，波普插画风格",
    author: "@popfizz",
    likes: "7.2k",
    kind: "image",
    style: "orbit",
    palette: ["#0e3a37", "#1fa58f", "#c8ffe6"],
    accent: "#ffe45c",
    ratio: "square",
    target: { type: "auto" },
  },
];
