import type { WorkflowNode, WorkflowSlot, WorkflowSpec } from "@miragari/aigc-workflow";
import type {
  WorkflowAssetSlot,
  WorkflowOptionDef,
  WorkflowPreset,
  WorkflowTextField,
} from "../studio-types";
import raw from "./data/holopix-game-templates.json";
import { PRESET_IMAGE_ASSETS, defineWorkflowPreset } from "./helpers";

/**
 * 游戏美术工作流（源自 AIGC 模板库归档 · Holopix「模板列表」）。
 *
 * 这批模板的形态是「固定提示词 + 少量可填项」：单节点出图，用户只需补素材与选项。
 * 这里用一个通用转换器把归档 JSON 变成标准 WorkflowSpec，而不是逐个手写：
 *  - image-uploader / referImageCount → 素材插槽（提示词里的「图像N」按槽位顺序对应）
 *  - text → 文本输入项；slider → 数值下拉；dropdown-text → 下拉（展示名 → 实际注入的长描述）
 *  - 带 smartPromptRules 的模板 → 先由 LLM 节点按规则写出生图提示词，再交给出图节点
 */

type RawSlot = {
  ph: string;
  type: "text" | "slider" | "dropdown-text" | "image-uploader" | string;
  name: string;
  placeholder: string;
  required: boolean;
  props: {
    min?: number;
    max?: number;
    step?: number;
    def?: number;
    unit?: string;
    options?: Array<{ label: string; value: string }>;
    defaultIndex?: number;
  };
};

type RawTemplate = {
  id: number;
  name: string;
  description: string;
  tags: string[];
  model: string;
  aspect: string;
  quality: string;
  refCount: number;
  outputCount: number;
  prompt: string;
  smartRules: string;
  slots: RawSlot[];
};

const GROUP_RULES: Array<[string, RegExp]> = [
  [
    "图像工具",
    /去除器|修复|强化|提取器|翻译器|消除器|拆分|直出透明背景|风格转换器|光源修改器|多图融合/,
  ],
  ["游戏运营", /运营|海报|官网|Logo|logo|lgo|商店|市场宣传|弹窗/],
  ["游戏特效", /特效/],
  ["游戏图标", /图标|ICON|Icon|Slots/],
  ["游戏界面", /界面|UI|控件|关卡/],
  ["游戏场景", /场景|地图|建筑|氛围|植物|等距|四视图/],
  ["游戏角色", /角色|怪物|NPC|Q版|动作|表情|三视图|体型|换装|进化|鱼类|炮台/],
];

function groupOf(t: RawTemplate): string {
  const text = `${t.name} ${t.tags.join(" ")}`;
  for (const [group, re] of GROUP_RULES) if (re.test(text)) return group;
  return "游戏概念";
}

function rangeOptions(p: RawSlot["props"]): string[] {
  const min = p.min ?? 1;
  const max = p.max ?? min;
  const step = Math.max(1, p.step ?? 1);
  const out: string[] = [];
  for (let v = min; v <= max && out.length < 30; v += step) out.push(String(v));
  return out;
}

function buildPreset(t: RawTemplate): WorkflowPreset {
  const group = groupOf(t);
  const id = `wf.game.${t.id}`;

  // ── 1. 插槽整理 ──
  const keyOf: Record<string, string> = {};
  const counters: Record<string, number> = {};
  const next = (prefix: string) => {
    counters[prefix] = (counters[prefix] ?? 0) + 1;
    return `${prefix}${counters[prefix]}`;
  };

  const imageSlots: WorkflowAssetSlot[] = [];
  const textFields: WorkflowTextField[] = [];
  const optionDefs: WorkflowOptionDef[] = [];
  const specSlots: WorkflowSlot[] = [];
  const requiredText = new Set<string>();

  const pushImage = (label: string, hint?: string) => {
    const key = next("img");
    imageSlots.push({
      key,
      label,
      mediaKind: "image",
      required: true,
      ...(hint ? { hint } : {}),
      presets: [
        PRESET_IMAGE_ASSETS.charSquare,
        PRESET_IMAGE_ASSETS.sceneClassic,
        PRESET_IMAGE_ASSETS.productHero,
      ],
      ...(imageSlots.length === 0 ? { defaultPresetId: PRESET_IMAGE_ASSETS.charSquare.id } : {}),
    });
    specSlots.push({ name: key, label, kind: "image", required: true });
    return key;
  };

  const uploaders = t.slots.filter((s) => s.type === "image-uploader");
  if (uploaders.length > 0) {
    for (const s of uploaders)
      keyOf[s.ph] = pushImage(s.name || "参考图", s.placeholder || undefined);
  } else {
    for (let i = 0; i < Math.max(1, t.refCount); i += 1) {
      pushImage(
        t.refCount > 1 ? `图像 ${i + 1}` : "参考图",
        t.refCount > 1 ? "按模板说明对应提示词中的图像序号" : undefined,
      );
    }
  }

  for (const s of t.slots) {
    if (s.type === "text") {
      const key = next("t");
      keyOf[s.ph] = key;
      textFields.push({
        key,
        label: s.name.replace(/[：:]\s*$/, "") || "补充说明",
        ...(s.placeholder ? { placeholder: s.placeholder } : {}),
        required: s.required,
        multiline: true,
      });
      specSlots.push({
        name: key,
        label: s.name,
        kind: "text",
        required: s.required,
        default: "",
      });
      if (s.required) requiredText.add(key);
    } else if (s.type === "slider") {
      const key = next("s");
      keyOf[s.ph] = key;
      const options = rangeOptions(s.props);
      const def = String(s.props.def ?? options[0] ?? "1");
      optionDefs.push({
        key,
        label: s.name,
        options,
        defaultValue: options.includes(def) ? def : (options[0] ?? def),
        slider: {
          min: s.props.min ?? 1,
          max: s.props.max ?? s.props.min ?? 1,
          step: Math.max(1, s.props.step ?? 1),
          ...(s.props.unit ? { unit: s.props.unit } : {}),
        },
      });
      specSlots.push({ name: key, label: s.name, kind: "text", default: def });
    } else if (s.type === "dropdown-text") {
      const key = next("d");
      keyOf[s.ph] = key;
      const opts = s.props.options ?? [];
      const labels = opts.map((o) => o.label);
      const defLabel = labels[s.props.defaultIndex ?? 0] ?? labels[0] ?? "";
      optionDefs.push({
        key,
        label: s.name,
        options: labels,
        defaultValue: defLabel,
        valueMap: Object.fromEntries(opts.map((o) => [o.label, o.value])),
      });
      specSlots.push({ name: key, label: s.name, kind: "text", default: opts[0]?.value ?? "" });
    }
  }

  // 个别模板用 {{promptN}} 指代第 N 个文本项
  const textKeys = textFields.map((f) => f.key);
  const resolveKey = (type: string, n: string): string | undefined =>
    keyOf[`${type}${n}`] ?? (type === "prompt" ? textKeys[Number(n) - 1] : undefined);

  const transform = (tpl: string, imageAs: "label" | "slot"): string =>
    tpl.replace(/\{\{([a-z-]+?)(\d+)\}\}/g, (_m, type: string, n: string) => {
      if (type === "image-uploader") {
        const key = keyOf[`image-uploader${n}`];
        return imageAs === "slot" && key ? `{{start.slots.${key}}}` : `图像${n}`;
      }
      const key = resolveKey(type, n);
      if (!key) return "";
      return requiredText.has(key) || key.startsWith("s") || key.startsWith("d")
        ? `{{start.slots.${key}}}`
        : `{{start.slots.${key}?}}`;
    });

  // ── 2. 节点 ──
  const target = /banana/i.test(t.model) ? "image.nano-banana" : "image.gpt";
  const requirements = [
    t.aspect === "smart" ? "画幅与参考图保持一致" : `画幅 ${t.aspect}`,
    t.quality || "2K",
    "严格遵循提示词中的排版与背景要求，无多余文字水印",
  ].join("，");
  const assetBindings = imageSlots.map((s, i) => ({
    source: `{{start.slots.${s.key}}}`,
    roleHint: `图像${i + 1}`,
  }));

  const smart = Boolean(t.smartRules.trim());
  const nodes: WorkflowNode[] = [{ id: "start", type: "start", title: "素材与选项" }];
  const edges: WorkflowSpec["edges"] = [];
  if (smart) {
    nodes.push({
      id: "llm_prompt",
      type: "llm",
      title: "按规则撰写生图提示词",
      mode: "text",
      system:
        "你是资深游戏美术提示词专家。严格按用户给出的规则工作，只输出最终可直接投喂生图模型的中文提示词，不要任何解释或标题。",
      prompt: [
        transform(t.smartRules, "slot"),
        // 规则里没有显式引用图片槽位时，把参考图一并交给 LLM（走 Vision）
        ...(uploaders.length === 0
          ? imageSlots.map((s, i) => `图像${i + 1}：{{start.slots.${s.key}}}`)
          : []),
      ].join("\n"),
    });
    edges.push({ from: "start", to: "llm_prompt" }, { from: "llm_prompt", to: "gen" });
  } else {
    edges.push({ from: "start", to: "gen" });
  }
  nodes.push({
    id: "gen",
    type: "generate",
    title: t.name,
    outputKind: "image",
    target,
    prompt: smart ? "{{llm_prompt.text}}" : transform(t.prompt, "label"),
    requirements,
    assetBindings,
  });
  nodes.push({ id: "end", type: "end", title: "出图" });
  edges.push({ from: "gen", to: "end" });

  const spec: WorkflowSpec = {
    format: "aigc-workflow",
    version: 1,
    meta: {
      id,
      name: t.name,
      version: "1.0.0",
      summary: t.description,
      tags: ["game", group, ...t.tags].slice(0, 8),
    },
    slots: specSlots,
    nodes,
    edges,
    outputs: [{ name: "result", kind: "image", source: "{{gen.outputs.0}}" }],
  };

  return defineWorkflowPreset({
    id,
    name: t.name,
    tag: group,
    group,
    summary: t.description,
    promptMode: "none",
    promptPlaceholder: "模板已内置提示词：补齐上方素材与选项即可，无需再写提示词",
    inputSlots: imageSlots,
    ...(optionDefs.length > 0 ? { inputOptions: optionDefs } : {}),
    ...(textFields.length > 0 ? { inputTexts: textFields } : {}),
    spec,
  });
}

export const GAME_WORKFLOW_PRESETS: WorkflowPreset[] = (raw as RawTemplate[]).map(buildPreset);

export const GAME_GROUP_ORDER = [
  "游戏角色",
  "游戏图标",
  "游戏界面",
  "游戏场景",
  "游戏特效",
  "游戏运营",
  "游戏概念",
] as const;
