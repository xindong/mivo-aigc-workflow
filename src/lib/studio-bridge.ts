import { CAPABILITY_PRESETS, WORKFLOW_PRESETS } from "./mock-catalog";
import type {
  ArtifactOutput,
  AttachedAsset,
  DagDisplayEdge,
  DagDisplayNode,
  FilledSlotAsset,
  LiveStatus,
  NodeTextOutput,
  ProviderConfig,
  TargetSelection,
  TheaterStep,
} from "./studio-types";

export interface ExecutionCallbacks {
  onStatus: (status: LiveStatus, title: string) => void;
  onDagInit: (wfName: string, nodes: DagDisplayNode[], edges: DagDisplayEdge[]) => void;
  onNodePatch: (nodeId: string, patch: Partial<DagDisplayNode>) => void;
  onStepUpsert: (step: TheaterStep) => void;
  onArtifact: (artifact: ArtifactOutput) => void;
  onTextOutput: (nodeId: string, output: NodeTextOutput) => void;
}

/**
 * 未来接入 @miragari/async-exec + aigc-capabilities + aigc-router + aigc-workflow 的唯一桥接接口。
 * 当前阶段驱动真实多尺寸本地演示素材（图片/视频/音频）与 3D 占位；后续直接替换为真实 SDK 实现，零 UI 改动。
 */
export interface StudioBridge {
  execute(
    input: {
      prompt: string;
      target: TargetSelection;
      params: Record<string, string>;
      assets: AttachedAsset[];
      slotAssets: FilledSlotAsset[];
    },
    cb: ExecutionCallbacks,
    signal: AbortSignal,
  ): Promise<void>;
  resumeAfterUnknown(
    nodes: DagDisplayNode[],
    cb: ExecutionCallbacks,
    signal: AbortSignal,
  ): Promise<void>;
  persistProviders(providers: ProviderConfig[]): void;
  loadProviders(defaults: ProviderConfig[]): ProviderConfig[];
}

const STORAGE_KEY = "aigc-studio.providers.v2";

function clockNow(): string {
  return new Date().toLocaleTimeString("zh-CN", { hour12: false });
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const id = window.setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(id);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

const ART_PALETTES: Array<{ palette: [string, string, string]; accent: string }> = [
  { palette: ["#2a0f1c", "#c2410c", "#ffb86b"], accent: "#ffe6a8" },
  { palette: ["#0c0a24", "#3b2a8f", "#9a7bff"], accent: "#ff7ad9" },
  { palette: ["#04202b", "#0f6b6e", "#6fe0c8"], accent: "#e2fff7" },
  { palette: ["#2a1530", "#c04a7a", "#ffb4a2"], accent: "#fff1c9" },
  { palette: ["#161030", "#745ef5", "#58e0d1"], accent: "#ac98ff" },
];

interface DemoMediaItem {
  url?: string;
  ratio: string;
  dimensions: string;
  label: string;
  durationSec?: number;
  fileName?: string;
}

const DEMO_IMAGES: DemoMediaItem[] = [
  { url: "/demo-assets/img-21x9.png", ratio: "21:9", dimensions: "2194×918", label: "超宽影院" },
  { url: "/demo-assets/img-16x9.jpg", ratio: "16:9", dimensions: "1376×768", label: "宽屏镜头" },
  { url: "/demo-assets/img-1x1-a.jpg", ratio: "1:1", dimensions: "2048×2048", label: "方构图" },
  { url: "/demo-assets/img-9x21.png", ratio: "9:21", dimensions: "1030×2410", label: "超长竖版" },
  { url: "/demo-assets/img-3x1.png", ratio: "3:1", dimensions: "2172×724", label: "全景横幅" },
  { url: "/demo-assets/img-4x3.png", ratio: "4:3", dimensions: "1200×896", label: "经典 4:3" },
  { url: "/demo-assets/img-3x4.jpg", ratio: "3:4", dimensions: "1280×1707", label: "竖版海报" },
  { url: "/demo-assets/img-3x2.jpg", ratio: "3:2", dimensions: "1248×832", label: "胶片 3:2" },
  { url: "/demo-assets/img-9x14.jpg", ratio: "9:14", dimensions: "1440×2304", label: "竖屏主图" },
  { url: "/demo-assets/img-1x1-b.jpg", ratio: "1:1", dimensions: "2048×2048", label: "方图备选" },
];

const DEMO_VIDEOS: DemoMediaItem[] = [
  {
    url: "/demo-assets/vid-16x9.mp4",
    ratio: "16:9",
    dimensions: "1280×720",
    durationSec: 6.1,
    label: "16:9 电影横屏",
  },
  {
    url: "/demo-assets/vid-9x16.mp4",
    ratio: "9:16",
    dimensions: "496×864",
    durationSec: 4.0,
    label: "9:16 短视频竖屏",
  },
  {
    url: "/demo-assets/vid-1x1.mp4",
    ratio: "1:1",
    dimensions: "960×960",
    durationSec: 10.1,
    label: "1:1 方屏镜头",
  },
  {
    url: "/demo-assets/vid-3x4.mp4",
    ratio: "3:4",
    dimensions: "560×752",
    durationSec: 5.1,
    label: "3:4 竖构图",
  },
  {
    url: "/demo-assets/vid-4x3.mp4",
    ratio: "4:3",
    dimensions: "1112×834",
    durationSec: 5.0,
    label: "4:3 复古画幅",
  },
];

const DEMO_AUDIOS: DemoMediaItem[] = [
  {
    url: "/demo-assets/aud-voice.mp3",
    ratio: "MP3",
    dimensions: "4.4s · 44.1kHz",
    durationSec: 4.4,
    label: "角色配音对白",
    fileName: "配音结果1.mp3",
  },
  {
    url: "/demo-assets/aud-cyber.mp3",
    ratio: "MP3",
    dimensions: "1:37 · 立体声",
    durationSec: 97.2,
    label: "赛博街道氛围 BGM",
    fileName: "晚上的赛博街道.mp3",
  },
  {
    url: "/demo-assets/aud-punk.mp3",
    ratio: "MP3",
    dimensions: "0:32 · 节拍音轨",
    durationSec: 32.5,
    label: "朋克高燃转场",
    fileName: "朋克音乐.mp3",
  },
  {
    url: "/demo-assets/aud-piano.mp3",
    ratio: "MP3",
    dimensions: "2:00 · 钢琴配乐",
    durationSec: 120.2,
    label: "尾声宁静钢琴",
    fileName: "宁静钢琴冥想.mp3",
  },
];

const DEMO_MODELS: DemoMediaItem[] = [
  {
    ratio: "GLB",
    dimensions: "1.1 MB · 48.2k tris",
    label: "高精度白模网格",
    fileName: "693a9faa1870b1b18d12b277.glb",
  },
  {
    ratio: "GLB",
    dimensions: "353 KB · 14.6k tris",
    label: "轻量低模 LOD",
    fileName: "69b7d6e88241e35071385134.glb",
  },
];

function buildPlanFromTarget(target: TargetSelection): {
  name: string;
  nodes: DagDisplayNode[];
  edges: DagDisplayEdge[];
} {
  if (target.type === "workflow") {
    const wf = WORKFLOW_PRESETS.find((w) => w.id === target.id) ?? WORKFLOW_PRESETS[0];
    if (wf) {
      return {
        name: wf.name,
        nodes: wf.nodes.map((n) => ({ ...n, status: "queued", elapsedMs: undefined })),
        edges: wf.edges,
      };
    }
  }
  if (target.type === "capability") {
    const cap = CAPABILITY_PRESETS.find((c) => c.id === target.id) ?? CAPABILITY_PRESETS[0];
    if (cap) {
      return {
        name: cap.name,
        nodes: [
          { id: "start", kind: "start", title: "输入", col: 0, status: "queued" },
          {
            id: "step_single",
            kind: "generate",
            title: cap.name,
            capabilityId: cap.id,
            mediaKind: cap.mediaKind,
            pinned: true,
            col: 1,
            status: "queued",
          },
          { id: "end", kind: "end", title: "输出", col: 2, status: "queued" },
        ],
        edges: [
          { id: "s1", from: "start", to: "step_single" },
          { id: "s2", from: "step_single", to: "end" },
        ],
      };
    }
  }

  const autoWf = WORKFLOW_PRESETS[0];
  return {
    name: autoWf?.name ?? "全模态制片管线",
    nodes: (autoWf?.nodes ?? []).map((n) => ({ ...n, status: "queued", elapsedMs: undefined })),
    edges: autoWf?.edges ?? [],
  };
}

function pickItemsForNode(
  node: DagDisplayNode,
  cursors: { img: number; vid: number; aud: number; m3d: number },
): DemoMediaItem[] {
  // 按节点类型产出不固定 1~4 个结果，覆盖所有比例
  if (node.id === "gen_concepts") {
    return DEMO_IMAGES.slice(0, 4); // 4 张：21:9, 16:9, 1:1, 9:21
  }
  if (node.id === "gen_scenes") {
    return DEMO_IMAGES.slice(4, 7); // 3 张：3:1, 4:3, 3:4
  }
  if (node.id === "gen_videos") {
    return DEMO_VIDEOS.slice(0, 4); // 4 段：16:9, 9:16, 1:1, 3:4
  }
  if (node.id === "gen_audio") {
    return DEMO_AUDIOS.slice(0, 3); // 3 段真实音频
  }
  if (node.id === "gen_3d") {
    return DEMO_MODELS.slice(0, 2); // 2 个 3D 占位
  }

  // 其余工作流 / 单能力节点按 1~4 随机数量抽取真实多尺寸素材
  const count =
    node.mediaKind === "model3d"
      ? 1 + (cursors.m3d % 2)
      : node.mediaKind === "audio"
        ? 2
        : node.mediaKind === "video"
          ? 2 + (cursors.vid % 2)
          : 2 + (cursors.img % 3); // 2~4

  const pool =
    node.mediaKind === "video"
      ? DEMO_VIDEOS
      : node.mediaKind === "audio"
        ? DEMO_AUDIOS
        : node.mediaKind === "model3d"
          ? DEMO_MODELS
          : DEMO_IMAGES;

  const picked: DemoMediaItem[] = [];
  for (let i = 0; i < count; i += 1) {
    const idx =
      node.mediaKind === "video"
        ? cursors.vid++
        : node.mediaKind === "audio"
          ? cursors.aud++
          : node.mediaKind === "model3d"
            ? cursors.m3d++
            : cursors.img++;
    const item = pool[idx % pool.length];
    if (item) picked.push(item);
  }
  return picked;
}

export function createUiPreviewBridge(): StudioBridge {
  return {
    async execute({ prompt, target, params, slotAssets }, cb, signal) {
      // TODO(sdk): 替换为 @miragari/aigc-router + @miragari/aigc-workflow 真实执行管线
      cb.onStatus("planning", "正在解析输入槽位与编排链路…");
      const rawPlan = buildPlanFromTarget(target);
      // 响应「3D 建模 = 仅 2D 链路」选项，动态裁剪 3D 节点
      const skip3d = params.asset3d === "仅 2D 链路";
      const plan = skip3d
        ? {
            ...rawPlan,
            nodes: rawPlan.nodes.filter((n) => n.id !== "gen_3d"),
            edges: rawPlan.edges.filter((e) => e.from !== "gen_3d" && e.to !== "gen_3d"),
          }
        : rawPlan;
      cb.onDagInit(plan.name, plan.nodes, plan.edges);

      const paramValues = Object.values(params).filter(Boolean);
      const prepSummary = [
        slotAssets.length > 0 ? `已备 ${slotAssets.length} 份素材` : "",
        paramValues.length > 0 ? paramValues.join(" · ") : "",
        prompt ? prompt.slice(0, 48) : "",
      ]
        .filter(Boolean)
        .join(" / ");

      cb.onStepUpsert({
        id: "step-route",
        nodeId: "start",
        title: target.type === "auto" ? "智能路由选型" : `装载 ${plan.name}`,
        tag: target.type === "auto" ? "ROUTER" : slotAssets.length > 0 ? "SLOTS READY" : "PRESET",
        status: "running",
        detail: prepSummary || "按默认预设启动管线",
      });

      await sleep(420, signal);

      cb.onNodePatch("start", { status: "succeeded", elapsedMs: 12 });
      cb.onStepUpsert({
        id: "step-route",
        nodeId: "start",
        title: target.type === "auto" ? `已路由至 ${plan.name}` : `已装载 ${plan.name}`,
        tag: paramValues.length > 0 ? paramValues.slice(0, 2).join(" · ") : "VALIDATED",
        status: "succeeded",
        latencyMs: 260,
        detail: prepSummary || undefined,
      });

      const workNodes = plan.nodes.filter((n) => n.kind !== "start" && n.kind !== "end");
      let artIdx = Math.floor(Math.random() * ART_PALETTES.length);
      const cursors = { img: 0, vid: 0, aud: 0, m3d: 0 };

      for (const node of workNodes) {
        cb.onStatus("running", `${node.title} · ${node.capabilityId ?? node.kind}`);
        cb.onNodePatch(node.id, { status: "running" });
        cb.onStepUpsert({
          id: `step-${node.id}`,
          nodeId: node.id,
          title: node.title,
          tag: node.pinned ? "0-LLM PIN" : (node.capabilityId ?? node.kind).toUpperCase(),
          status: "running",
          pinned: node.pinned,
          detail:
            node.kind === "llm"
              ? "拆解镜头语言、多画幅构图与音画节奏…"
              : node.mediaKind === "model3d"
                ? "重建 3D 网格拓扑与 PBR 材质贴图（占位预览）…"
                : node.mediaKind === "audio"
                  ? "合成角色配音、立体声环境音与节拍轨…"
                  : node.pinned
                    ? "跳过 LLM 规划 · 直接参数校验提交"
                    : "编译参数并通过本地 Schema 校验",
        });

        const t0 = performance.now();
        await sleep(620, signal);
        const elapsedMs = Math.round(performance.now() - t0);

        cb.onNodePatch(node.id, { status: "succeeded", elapsedMs });

        if (node.kind === "llm") {
          const styleLine = params.style ? `美术风格「${params.style}」` : "电影级光影";
          const pacingLine = params.pacing ? `镜头节奏「${params.pacing}」` : "克制慢推";
          const slotLine =
            slotAssets.length > 0
              ? `参考资产：${slotAssets.map((s) => `${s.slotLabel}（${s.name}）`).join("、")}`
              : "无外置参考资产，由模型自由构想";

          cb.onStepUpsert({
            id: `step-${node.id}`,
            nodeId: node.id,
            title: node.title,
            tag: node.capabilityId ?? node.kind,
            status: "succeeded",
            latencyMs: elapsedMs,
            detail: "已输出 4 镜分镜脚本与多画幅构图提示词",
          });
          cb.onTextOutput(node.id, {
            title: node.title,
            model: node.capabilityId ?? "llm",
            createdAt: clockNow(),
            content: [
              `导演指令：${prompt || `（零 Prompt 选项驱动 · ${styleLine} / ${pacingLine}）`}`,
              `• ${slotLine}`,
              `• 视觉定妆（${params.aspect ?? "21:9 / 16:9 / 1:1 / 9:21"}）：沿用${styleLine}，兼顾横屏电影与竖屏流媒体裁切安全区。`,
              skip3d
                ? "• 2D 快速链路：已按选项跳过 3D 建模，直接进入多画幅场景精绘与镜头合成。"
                : "• 3D 主角资产（GLB）：导出高模白模与低模 LOD，供下游镜头保持跨视角结构一致。",
              `• 镜头与音景：采用${pacingLine}，人声对白居干声前景，氛围音轨铺底。`,
            ].join("\n"),
          });
        }

        if (node.kind === "generate") {
          const items = pickItemsForNode(node, cursors);
          cb.onStepUpsert({
            id: `step-${node.id}`,
            nodeId: node.id,
            title: node.title,
            tag: node.capabilityId ?? node.kind,
            status: "succeeded",
            latencyMs: elapsedMs,
            pinned: node.pinned,
            detail: `已产出 ${items.length} 项（${items.map((x) => x.ratio).join(" / ")}）`,
          });

          for (const item of items) {
            const swatch = ART_PALETTES[artIdx % ART_PALETTES.length] ?? {
              palette: ["#161030", "#745ef5", "#58e0d1"] as [string, string, string],
              accent: "#ac98ff",
            };
            artIdx += 1;
            cb.onArtifact({
              id: crypto.randomUUID(),
              nodeId: node.id,
              title: items.length > 1 ? `${node.title} · ${item.label}` : `${node.title}`,
              kind:
                node.mediaKind === "video"
                  ? "video"
                  : node.mediaKind === "audio"
                    ? "audio"
                    : node.mediaKind === "model3d"
                      ? "model3d"
                      : "image",
              meta: `${node.capabilityId ?? node.title} · ${item.dimensions}`,
              ratio: item.ratio,
              createdAt: clockNow(),
              palette: swatch.palette,
              accent: swatch.accent,
              variantLabel: items.length > 1 ? item.ratio : undefined,
              mediaUrl: item.url,
              dimensions: item.dimensions,
              durationSec: item.durationSec,
              fileName: item.fileName,
            });
          }
        }
      }

      cb.onNodePatch("end", { status: "succeeded", elapsedMs: 6 });
      cb.onStatus("succeeded", "全部生成完成");
    },

    async resumeAfterUnknown(nodes, cb, signal) {
      // TODO(sdk): 替换为 executor.resolve() + #resume 续跑
      cb.onStatus("running", "人工放行 · 正在从断点续跑…");
      const pending = nodes.filter((n) => n.status === "unknown" || n.status === "queued");
      for (const node of pending) {
        if (node.kind === "start" || node.kind === "end") continue;
        cb.onNodePatch(node.id, { status: "running" });
        cb.onStepUpsert({
          id: `step-${node.id}`,
          nodeId: node.id,
          title: `${node.title} (#resume)`,
          tag: "RESUME",
          status: "running",
        });
        const t0 = performance.now();
        await sleep(640, signal);
        const elapsedMs = Math.round(performance.now() - t0);
        cb.onNodePatch(node.id, { status: "succeeded", elapsedMs });
        cb.onStepUpsert({
          id: `step-${node.id}`,
          nodeId: node.id,
          title: node.title,
          tag: node.capabilityId ?? "OK",
          status: "succeeded",
          latencyMs: elapsedMs,
        });
      }
      cb.onNodePatch("end", { status: "succeeded", elapsedMs: 5 });
      cb.onStatus("succeeded", "断点续跑完成");
    },

    persistProviders(providers) {
      try {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(
            providers.map((p) => ({ id: p.id, apiKey: p.apiKey, baseUrl: p.baseUrl })),
          ),
        );
      } catch {
        // Ignore storage restrictions
      }
    },

    loadProviders(defaults) {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return defaults;
        const parsed = JSON.parse(raw) as Array<{ id: string; apiKey?: string; baseUrl?: string }>;
        const byId = new Map(parsed.map((item) => [item.id, item]));
        return defaults.map((p) => {
          const hit = byId.get(p.id);
          return hit ? { ...p, apiKey: hit.apiKey ?? "", baseUrl: hit.baseUrl ?? "" } : p;
        });
      } catch {
        return defaults;
      }
    },
  };
}
