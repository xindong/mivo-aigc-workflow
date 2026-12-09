import type { WorkflowNode, WorkflowSlot, WorkflowSpec } from "@miragari/aigc-workflow";
import type {
  WorkflowAssetSlot,
  WorkflowOptionDef,
  WorkflowPreset,
  WorkflowTextField,
} from "../studio-types";
import templates from "./data/imported-templates.json";
import skills from "./data/skills.json";
import { PRESET_IMAGE_ASSETS, defineWorkflowPreset } from "./helpers";

/**
 * 模板库导入的工作流（TapNow / BytePlus / Lovart / 小云雀 + Agent Skill 技能工作流 + 组合工作流）。
 *
 * 数据由 scripts/convert-templates.py 从归档转换成统一的中间格式（IR），这里把 IR 展开成标准 WorkflowSpec：
 *  - 提示词里 {{S:key}} → 输入项，{{N:id}} → 上游 LLM 节点文本
 *  - 节点 inputs → 素材引用（LLM 节点走 Vision，生成节点走 assetBindings）
 *  - 节点 skills → 把对应的 Skill（纯提示词片段）注入该 LLM 节点的 system；并行的多个 LLM 节点可各注入不同技能
 */

type IrSlot = {
  key: string;
  kind: "image" | "text" | "choice";
  label: string;
  required?: boolean;
  default?: string;
  placeholder?: string;
  hint?: string;
  options?: string[];
};
type IrInput = { ref: string; label: string };
type IrNode = {
  id: string;
  kind: "llm" | "image" | "video";
  title: string;
  prompt: string;
  system?: string;
  skills?: string[];
  inputs?: IrInput[];
  target?: string;
  req?: string;
};
type IrWorkflow = {
  id: string;
  name: string;
  summary: string;
  group: string;
  tags: string[];
  source: string;
  slots: IrSlot[];
  nodes: IrNode[];
  outputs: string[];
};
type Skill = { id: string; name: string; description: string; body: string };

const SKILL_MAP = new Map((skills as Skill[]).map((s) => [s.id, s]));

const DEFAULT_LLM_SYSTEM =
  "你是专业的 AIGC 创作助手。严格按用户给出的指令工作，不要反问或索取更多信息，信息不足时按最合理的默认假设补全，直接输出最终成果。";

/** 原始模板里自带的 {{变量}} 不是引擎语法，改成方括号避免被当作引用解析 */
const neutralize = (text: string): string => text.replace(/\{\{(?!S:|N:)([^{}]*)\}\}/g, "[$1]");

function systemFor(node: IrNode): string {
  const base = node.system ?? DEFAULT_LLM_SYSTEM;
  if (!node.skills?.length) return base;
  const blocks = node.skills
    .map((id) => SKILL_MAP.get(id))
    .filter((s): s is Skill => Boolean(s))
    .map((s) => `# 技能：${s.name}\n${neutralize(s.body)}`);
  return [
    base,
    "下面是你需要遵循的专业技能规范（Skill）。严格按其方法与格式要求工作；忽略其中关于外部工具、插件、文件或平台环境的调用说明，直接在本次回复中给出最终成果。",
    ...blocks,
  ].join("\n\n");
}

function oneLine(s: string, n: number): string {
  const t = s
    .replace(/\[[^\]]{1,8}\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

function buildPreset(w: IrWorkflow): WorkflowPreset {
  const imageSlots: WorkflowAssetSlot[] = [];
  const textFields: WorkflowTextField[] = [];
  const optionDefs: WorkflowOptionDef[] = [];
  const specSlots: WorkflowSlot[] = [];
  const slotKind = new Map<string, IrSlot>();

  for (const s of w.slots) {
    slotKind.set(s.key, s);
    if (s.kind === "image") {
      imageSlots.push({
        key: s.key,
        label: s.label,
        mediaKind: "image",
        required: true,
        ...(s.hint ? { hint: s.hint } : {}),
        presets: [
          PRESET_IMAGE_ASSETS.charSquare,
          PRESET_IMAGE_ASSETS.sceneClassic,
          PRESET_IMAGE_ASSETS.productHero,
        ],
        ...(imageSlots.length === 0 ? { defaultPresetId: PRESET_IMAGE_ASSETS.charSquare.id } : {}),
      });
      specSlots.push({ name: s.key, label: s.label, kind: "image", required: true });
    } else if (s.kind === "choice") {
      const options = s.options ?? [];
      const def = s.default && options.includes(s.default) ? s.default : (options[0] ?? "");
      optionDefs.push({ key: s.key, label: s.label, options, defaultValue: def });
      specSlots.push({
        name: s.key,
        label: s.label,
        kind: "text",
        default: def,
      });
    } else {
      textFields.push({
        key: s.key,
        label: s.label,
        ...(s.placeholder ? { placeholder: s.placeholder } : {}),
        required: Boolean(s.required),
        multiline: true,
      });
      specSlots.push({
        name: s.key,
        label: s.label,
        kind: "text",
        required: Boolean(s.required),
        default: s.default ?? "",
      });
    }
  }

  const slotRef = (key: string): string => {
    const s = slotKind.get(key);
    if (!s) return "";
    const optional = s.kind === "text" && !s.required && !s.default;
    return `{{start.slots.${key}${optional ? "?" : ""}}}`;
  };
  const mediaRef = (ref: string): string => {
    const [t, id] = [ref.slice(0, 1), ref.slice(2)];
    return t === "S" ? `{{start.slots.${id}}}` : `{{${id}.outputs.0}}`;
  };
  const expand = (text: string): string =>
    neutralize(text)
      .replace(/\{\{S:(\w+)\}\}/g, (_m, k: string) => slotRef(k))
      .replace(/\{\{N:(\w+)\}\}/g, (_m, id: string) => `{{${id}.text}}`);

  const nodes: WorkflowNode[] = [{ id: "start", type: "start", title: "素材与选项" }];
  const edges: WorkflowSpec["edges"] = [];
  const hasOut = new Set<string>();
  const edgeKeys = new Set<string>();
  const addEdge = (from: string, to: string) => {
    const k = `${from}>${to}`;
    if (edgeKeys.has(k)) return;
    edgeKeys.add(k);
    edges.push({ from, to });
    hasOut.add(from);
  };

  for (const n of w.nodes) {
    const deps = new Set<string>();
    for (const m of n.prompt.matchAll(/\{\{N:(\w+)\}\}/g)) deps.add(m[1] as string);
    for (const i of n.inputs ?? []) if (i.ref.startsWith("N:")) deps.add(i.ref.slice(2));
    if (deps.size === 0) deps.add("start");

    const prompt = expand(n.prompt);
    const inputs = n.inputs ?? [];
    if (n.kind === "llm") {
      const imageLines = inputs.map((i, k) => `图像${k + 1}（${i.label}）：${mediaRef(i.ref)}`);
      nodes.push({
        id: n.id,
        type: "llm",
        title: n.title,
        mode: "text",
        system: systemFor(n),
        prompt: [prompt, ...imageLines].join("\n"),
      });
    } else {
      nodes.push({
        id: n.id,
        type: "generate",
        title: n.title,
        outputKind: n.kind,
        allowFallback: true,
        ...(n.target ? { target: n.target } : {}),
        prompt,
        ...(n.req ? { requirements: n.req } : {}),
        assetBindings: inputs.map((i, k) => ({
          source: mediaRef(i.ref),
          roleHint: `${i.label || `参考${k + 1}`}`,
        })),
      });
    }
    for (const d of deps) addEdge(d, n.id);
  }
  nodes.push({ id: "end", type: "end", title: "结果" });
  for (const n of w.nodes) if (!hasOut.has(n.id)) addEdge(n.id, "end");

  const byId = new Map(w.nodes.map((n) => [n.id, n]));
  const outputs: WorkflowSpec["outputs"] = w.outputs.map((id, i) => {
    const n = byId.get(id) as IrNode;
    return n.kind === "llm"
      ? { name: `result${i + 1}`, kind: "text", source: `{{${id}.text}}` }
      : { name: `result${i + 1}`, kind: n.kind, source: `{{${id}.outputs.0}}` };
  });

  const spec: WorkflowSpec = {
    format: "aigc-workflow",
    version: 1,
    meta: {
      id: w.id,
      name: w.name,
      version: "1.0.0",
      summary: oneLine(w.summary, 160) || w.name,
      tags: [w.group, ...w.tags].filter(Boolean).slice(0, 6),
    },
    slots: specSlots,
    nodes,
    edges,
    outputs,
  };

  return defineWorkflowPreset({
    id: w.id,
    name: w.name,
    tag: w.group,
    group: w.group,
    summary: oneLine(w.summary, 120) || w.name,
    promptMode: "none",
    promptPlaceholder: "模板已内置提示词：补齐上方素材与选项即可，无需再写提示词",
    inputSlots: imageSlots,
    ...(optionDefs.length > 0 ? { inputOptions: optionDefs } : {}),
    ...(textFields.length > 0 ? { inputTexts: textFields } : {}),
    spec,
  });
}

export const IMPORTED_WORKFLOW_PRESETS: WorkflowPreset[] = (templates as IrWorkflow[]).map(
  buildPreset,
);

export const IMPORTED_GROUP_ORDER = [
  "短剧影视",
  "电商营销",
  "角色人像",
  "漫画动画",
  "品牌设计",
  "场景空间",
  "特效创意",
  "提示词技能",
  "其他创作",
] as const;
