import type { TargetSelection, WorkflowPreset } from "../studio-types";
import { GAME_WORKFLOW_PRESETS } from "./game-templates";
import { IMPORTED_WORKFLOW_PRESETS } from "./imported-templates";
import { WORKFLOW_PRESETS_PART1 } from "./presets-part1";
import { WORKFLOW_PRESETS_PART2 } from "./presets-part2";

export { deriveDagDisplay } from "./helpers";

/** 10 套复杂工作流 + 61 套游戏美术模板工作流（Holopix）。前者源于真实 AIGC 模板库归档（BytePlus / TapNow / 小云雀 / Lovart）并适配 Mivo 16 项能力的复杂工作流 */
export const WORKFLOW_PRESETS: WorkflowPreset[] = [
  ...WORKFLOW_PRESETS_PART1,
  ...WORKFLOW_PRESETS_PART2,
  ...GAME_WORKFLOW_PRESETS,
  ...IMPORTED_WORKFLOW_PRESETS,
];

export const QUICK_SPARKS: Array<{
  label: string;
  prompt: string;
  target: TargetSelection;
}> = [
  {
    label: "产品撕贴纸反转广告",
    prompt: "保留桌面自然光影，把产品变成微翘厚贴纸，一只手撕开后露出干净空桌面",
    target: { type: "workflow", id: "wf.sticker-peel-ad" },
  },
  {
    label: "JSON 电影四镜预告片",
    prompt: "末日雨夜都市，独行机械师在霓虹废墟中唤醒沉睡的远古巨像，35mm 变形宽银幕",
    target: { type: "workflow", id: "wf.cinema-json-storyboard" },
  },
  {
    label: "角色三视图 → 3D 资产工坊",
    prompt: "蒸汽波机械探险家，复古皮革长风衣叠加黄铜齿轮护肩，生成纯白底三视图与可导出 GLB 模型",
    target: { type: "workflow", id: "wf.character-turnaround-3d" },
  },
  {
    label: "多光影棚拍矩阵（免写词）",
    prompt: "",
    target: { type: "workflow", id: "wf.relight-studio-grid" },
  },
  {
    label: "3D 立体翻页画册跃出",
    prompt: "精装艺术画册在阳光木桌翻开，主打商品从平面印刷瞬间立体跃出纸面",
    target: { type: "workflow", id: "wf.3d-popup-catalog" },
  },
];
