import type { WorkflowSpec } from "@miragari/aigc-workflow";
import { mediaKindForCapabilityId } from "../mivo-catalog";
import type {
  DagDisplayEdge,
  DagDisplayNode,
  PresetAssetItem,
  PromptMode,
  WorkflowAssetSlot,
  WorkflowOptionDef,
  WorkflowPreset,
  WorkflowTextField,
} from "../studio-types";

export const PRESET_IMAGE_ASSETS = {
  charSquare: {
    id: "preset-char-square",
    label: "方构图主角",
    mediaKind: "image",
    url: "/demo-assets/img-1x1-a.jpg",
    meta: "1:1 · 2048×2048",
  },
  charPoster: {
    id: "preset-char-poster",
    label: "竖版海报角色",
    mediaKind: "image",
    url: "/demo-assets/img-3x4.jpg",
    meta: "3:4 · 1280×1707",
  },
  charFilm: {
    id: "preset-char-film",
    label: "胶片人像",
    mediaKind: "image",
    url: "/demo-assets/img-3x2.jpg",
    meta: "3:2 · 1248×832",
  },
  sceneWide: {
    id: "preset-scene-wide",
    label: "超宽影院景别",
    mediaKind: "image",
    url: "/demo-assets/img-21x9.png",
    meta: "21:9 · 2194×918",
  },
  sceneClassic: {
    id: "preset-scene-classic",
    label: "经典 4:3 场景",
    mediaKind: "image",
    url: "/demo-assets/img-4x3.png",
    meta: "4:3 · 1200×896",
  },
  sceneTall: {
    id: "preset-scene-tall",
    label: "竖屏视觉图",
    mediaKind: "image",
    url: "/demo-assets/img-9x14.jpg",
    meta: "9:14 · 1440×2304",
  },
  productHero: {
    id: "preset-product-hero",
    label: "方图商品样张",
    mediaKind: "image",
    url: "/demo-assets/img-1x1-b.jpg",
    meta: "1:1 · 2048×2048",
  },
  productWide: {
    id: "preset-product-wide",
    label: "横屏场景样张",
    mediaKind: "image",
    url: "/demo-assets/img-16x9.jpg",
    meta: "16:9 · 1376×768",
  },
  bannerUltra: {
    id: "preset-banner-ultra",
    label: "全景横幅物料",
    mediaKind: "image",
    url: "/demo-assets/img-3x1.png",
    meta: "3:1 · 2172×724",
  },
  comicPage: {
    id: "preset-comic-page",
    label: "长条漫画分镜",
    mediaKind: "image",
    url: "/demo-assets/img-9x21.png",
    meta: "9:21 · 1030×2410",
  },
} as const satisfies Record<string, PresetAssetItem>;

/**
 * 从真实 WorkflowSpec 自动派生前端 DAG 展示节点（按最长依赖路径分配拓扑列 col）与边，
 * 确保界面展示的拓扑与 @miragari/aigc-workflow 实际执行图 100% 同源。
 */
export function deriveDagDisplay(spec: WorkflowSpec): {
  nodes: DagDisplayNode[];
  edges: DagDisplayEdge[];
} {
  const incoming = new Map<string, string[]>();
  for (const node of spec.nodes) {
    incoming.set(node.id, []);
  }
  for (const edge of spec.edges) {
    incoming.get(edge.to)?.push(edge.from);
  }

  const colCache = new Map<string, number>();
  const visiting = new Set<string>();
  const getCol = (id: string): number => {
    const cached = colCache.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const preds = incoming.get(id) ?? [];
    const col = preds.length === 0 ? 0 : Math.max(...preds.map((p) => getCol(p))) + 1;
    visiting.delete(id);
    colCache.set(id, col);
    return col;
  };

  const nodes: DagDisplayNode[] = spec.nodes.map((node) => {
    const col = getCol(node.id);
    if (node.type === "start") {
      return { id: node.id, kind: "start", title: node.title ?? "输入", col, status: "queued" };
    }
    if (node.type === "end") {
      return { id: node.id, kind: "end", title: node.title ?? "输出", col, status: "queued" };
    }
    if (node.type === "llm") {
      return {
        id: node.id,
        kind: "llm",
        title: node.title,
        mediaKind: "llm",
        col,
        status: "queued",
      };
    }
    return {
      id: node.id,
      kind: "generate",
      title: node.title,
      capabilityId: node.pinned?.address.split("#")[0] ?? node.target,
      mediaKind:
        (node.pinned?.address
          ? mediaKindForCapabilityId(node.pinned.address.split("#")[0])
          : undefined) ?? (node.target ? mediaKindForCapabilityId(node.target) : node.outputKind),
      pinned: Boolean(node.pinned),
      pinnedAddress: node.pinned?.address,
      pinnable: Boolean(node.pinned),
      col,
      status: "queued",
    };
  });

  const edges: DagDisplayEdge[] = spec.edges.map((e, idx) => ({
    id: `${spec.meta.id}-e${idx + 1}`,
    from: e.from,
    to: e.to,
  }));

  return { nodes, edges };
}

export function defineWorkflowPreset(input: {
  id: string;
  name: string;
  tag: string;
  sourcePlatform?: string;
  sourceTitle?: string;
  summary: string;
  promptMode: PromptMode;
  promptPlaceholder: string;
  inputSlots?: WorkflowAssetSlot[];
  inputOptions?: WorkflowOptionDef[];
  inputTexts?: WorkflowTextField[];
  group?: string;
  spec: WorkflowSpec;
}): WorkflowPreset {
  const optionMap = new Map((input.inputOptions ?? []).map((o) => [o.key, o]));
  const assetSlotMap = new Map((input.inputSlots ?? []).map((s) => [s.key, s]));

  // 自动将 UI 选项枚举与预制素材同步进 WorkflowSpec.slots，保证单源一致且通过严格校验
  const hydratedSpec: WorkflowSpec = {
    ...input.spec,
    slots: input.spec.slots.map((slot) => {
      if (slot.kind === "choice" && (!slot.options || slot.options.length === 0)) {
        const opt = optionMap.get(slot.name);
        if (opt) {
          return {
            ...slot,
            default: slot.default ?? opt.defaultValue,
            options: opt.options.map((v) => ({ value: v, label: v })),
          };
        }
      }
      const assetSlot = assetSlotMap.get(slot.name);
      if (assetSlot && (!slot.presets || slot.presets.length === 0)) {
        return {
          ...slot,
          presets: assetSlot.presets.map((p) => ({
            id: p.id,
            label: p.label,
            description: p.meta,
            asset: { kind: p.mediaKind, url: p.url, label: p.label },
          })),
        };
      }
      return slot;
    }),
  };

  const { nodes, edges } = deriveDagDisplay(hydratedSpec);

  // 免写词模板的占位提示：写清「能做什么、要放什么、要填什么」，而不是泛泛的一句话
  let promptPlaceholder = input.promptPlaceholder;
  if (input.promptMode === "none" && promptPlaceholder.startsWith("模板已内置提示词")) {
    const lines = [input.summary.trim()];
    const imgs = (input.inputSlots ?? []).map((x) => x.label).filter(Boolean);
    const texts = (input.inputTexts ?? []).map((x) => x.label).filter(Boolean);
    if (imgs.length) lines.push(`放入素材：${imgs.join("、")}`);
    if (texts.length) lines.push(`填写：${texts.join("、")}`);
    if (!imgs.length && !texts.length) lines.push("模板已内置提示词，直接运行即可");
    promptPlaceholder = lines.filter(Boolean).join("\n");
  }
  return {
    id: input.id,
    name: input.name,
    tag: input.tag,
    ...(input.sourcePlatform ? { sourcePlatform: input.sourcePlatform } : {}),
    ...(input.sourceTitle ? { sourceTitle: input.sourceTitle } : {}),
    summary: input.summary,
    promptMode: input.promptMode,
    promptPlaceholder,
    inputSlots: input.inputSlots,
    inputOptions: input.inputOptions,
    ...(input.inputTexts ? { inputTexts: input.inputTexts } : {}),
    ...(input.group ? { group: input.group } : {}),
    spec: hydratedSpec,
    nodes,
    edges,
  };
}
