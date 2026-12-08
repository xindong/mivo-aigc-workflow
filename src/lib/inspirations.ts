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
    title: "撕贴纸反转广告",
    prompt: "冰镇气泡水实拍图变成边缘微翘的厚贴纸，一只手撕开后露出干净大理石桌面",
    author: "BytePlus 配方",
    likes: "12.4k",
    kind: "video",
    style: "dune",
    palette: ["#3a1a12", "#c0522c", "#ffc27a"],
    accent: "#ffe1a1",
    ratio: "portrait",
    target: { type: "workflow", id: "wf.sticker-peel-ad" },
  },
  {
    id: "ins-2",
    title: "JSON 电影四镜预告",
    prompt: "末日雨夜都市，独行机械师在霓虹废墟中唤醒沉睡的远古巨像，21:9 变形宽银幕",
    author: "TapNow 配方",
    likes: "18.9k",
    kind: "video",
    style: "orbit",
    palette: ["#0c0a24", "#2d1b69", "#8d6bff"],
    accent: "#ff7ad9",
    ratio: "landscape",
    target: { type: "workflow", id: "wf.cinema-json-storyboard" },
  },
  {
    id: "ins-3",
    title: "角色三视图 → 3D",
    prompt: "蒸汽波机械探险家，复古皮革长风衣与黄铜齿轮护肩，出纯白底三视图与可导出 GLB",
    author: "小云雀 × TapNow",
    likes: "9.8k",
    kind: "model3d",
    style: "bloom",
    palette: ["#3b2a20", "#a8714d", "#f0c9a0"],
    accent: "#ffe3c2",
    ratio: "square",
    target: { type: "workflow", id: "wf.character-turnaround-3d" },
  },
  {
    id: "ins-4",
    title: "虚拟试衣秀场大片",
    prompt: "模特高保真试穿新季风衣，巴黎街拍侧眸姿态并输出首尾帧走秀短片",
    author: "TapNow × BytePlus",
    likes: "21.7k",
    kind: "video",
    style: "prism",
    palette: ["#2a1530", "#c04a7a", "#ffb4a2"],
    accent: "#fff1c9",
    ratio: "portrait",
    target: { type: "workflow", id: "wf.virtual-tryon-runway" },
  },
  {
    id: "ins-5",
    title: "多光影商业棚拍",
    prompt: "",
    author: "TapNow 配方",
    likes: "15.3k",
    kind: "image",
    style: "tide",
    palette: ["#04202b", "#0f5d6e", "#5fd3c6"],
    accent: "#c7fff3",
    ratio: "landscape",
    target: { type: "workflow", id: "wf.relight-studio-grid" },
  },
  {
    id: "ins-6",
    title: "漫画去字动态番剧",
    prompt: "保留原手绘质感，去除对白气泡并拆分为两段日系剧场版微动番剧片段",
    author: "TapNow 配方",
    likes: "14.2k",
    kind: "video",
    style: "bloom",
    palette: ["#23163b", "#745ef5", "#ac98ff"],
    accent: "#fff3f6",
    ratio: "portrait",
    target: { type: "workflow", id: "wf.comic-to-anime" },
  },
  {
    id: "ins-7",
    title: "3D 立体翻页画册",
    prompt: "阳光木桌上的精装艺术菜单翻开，主打产品瞬间从平面纸页跃出变成 3D 实物",
    author: "BytePlus 配方",
    likes: "11.6k",
    kind: "video",
    style: "prism",
    palette: ["#0f1418", "#3b4a57", "#b9c7d3"],
    accent: "#9fe7ff",
    ratio: "landscape",
    target: { type: "workflow", id: "wf.3d-popup-catalog" },
  },
  {
    id: "ins-8",
    title: "爆款 Hook 剧情短剧",
    prompt: "超轻钛金属降噪耳机，巨物产品侧面飞入开场制造强反差，转场产品高光特写",
    author: "小云雀配方",
    likes: "16.4k",
    kind: "video",
    style: "dune",
    palette: ["#14100c", "#5c3b23", "#e0a96d"],
    accent: "#ffd08a",
    ratio: "portrait",
    target: { type: "workflow", id: "wf.drama-hook-commercial" },
  },
  {
    id: "ins-9",
    title: "品牌 VI 规范全案",
    prompt: "云野茶社 · 山风入盏，生成 VI 色板规范、包装样机、可分层 KV 海报与品牌片头",
    author: "小云雀 × Lovart",
    likes: "10.9k",
    kind: "image",
    style: "tide",
    palette: ["#061a1a", "#0e6b5a", "#7affc8"],
    accent: "#ff8de1",
    ratio: "landscape",
    target: { type: "workflow", id: "wf.brand-vi-visual-system" },
  },
  {
    id: "ins-10",
    title: "Seedream 旗舰直出",
    prompt: "漂浮在薄荷色星云里的琉璃透明香水瓶，极简商业棚拍，电影光影折射线",
    author: "Mivo Seedream",
    likes: "7.2k",
    kind: "image",
    style: "orbit",
    palette: ["#0e3a37", "#1fa58f", "#c8ffe6"],
    accent: "#ffe45c",
    ratio: "square",
    target: { type: "capability", id: "image.seedream" },
  },
];
