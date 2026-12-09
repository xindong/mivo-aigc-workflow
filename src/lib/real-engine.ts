import {
  DEFAULT_MIVO_MAX_INPUT_IMAGE_BYTES,
  MIVO_DRIVER_NAME,
  mivoArtifactPlugin,
  mivoDriver,
} from "@/mivo";
import {
  type AigcRouter,
  type BaseLlmClient,
  type InputAsset,
  type RouterEvent,
  type RouterRequest,
  type RunResult,
  createRouter,
  openaiCompatibleLlm,
} from "@miragari/aigc-router";
import {
  type AigcWorkflowEngine,
  MemoryRunStore,
  type NodeOutput,
  type SlotInputValue,
  type WorkflowAsset,
  type WorkflowEvent,
  type WorkflowRunSnapshot,
  type WorkflowSpec,
  createWorkflowEngine,
  defaultExtractArtifacts,
  openaiVisionLlm,
  pinNodeFromSnapshot,
  resolveSlotInputs,
  templatizePinnedNode,
  unpinNode,
  validatePinnedWorkflow,
} from "@miragari/aigc-workflow";
import {
  type ArtifactHooks,
  type Executor,
  MemoryStore,
  createExecutor,
} from "@miragari/async-exec/core";
import { ENABLE_AUTO_WORKFLOW_PLANNING } from "./feature-flags";
import { type MivoAuthGrant, ensureValidMivoApiKey, resolveMivoApiBaseUrl } from "./mivo-auth";
import { CAPABILITY_PRESETS, MIVO_CAPABILITIES, mediaKindForCapabilityId } from "./mivo-catalog";
import {
  lookupMivoFileIdByUrl,
  lookupMivoFileSizeById,
  rememberMivoFileIdForUrl,
} from "./mivo-library";
import { isLlmConfigured, isMivoConfigured, normalizeLlmBaseUrl } from "./settings-storage";
import { studioFetch, studioLog } from "./studio-logger";
import type {
  ArtifactOutput,
  AttachedAsset,
  AutoWorkflowConfig,
  DagDisplayEdge,
  DagDisplayNode,
  FilledSlotAsset,
  LiveStatus,
  LlmConnectionConfig,
  MivoConnectionConfig,
  NodeTextOutput,
  PlannedWorkflowDraft,
  SingleStepPinState,
  StepInspectDetails,
  StepSubEvent,
  TargetSelection,
  TheaterStep,
  WorkflowRunContext,
} from "./studio-types";
import { WORKFLOW_PRESETS } from "./workflows";
import { deriveDagDisplay } from "./workflows/helpers";

export interface RealExecutionCallbacks {
  onStatus: (status: LiveStatus, title: string) => void;
  onDagInit: (wfName: string, nodes: DagDisplayNode[], edges: DagDisplayEdge[]) => void;
  onNodePatch: (nodeId: string, patch: Partial<DagDisplayNode>) => void;
  onStepUpsert: (step: TheaterStep) => void;
  onArtifact: (artifact: ArtifactOutput) => void;
  onTextOutput: (nodeId: string, output: NodeTextOutput) => void;
  onRunId?: (runId: string) => void;
  onPlanReady?: (draft: PlannedWorkflowDraft) => void;
  onWorkflowContext?: (ctx: WorkflowRunContext) => void;
  onSingleStepCompiled?: (pin: SingleStepPinState) => void;
}

const ART_PALETTES: Array<{ palette: [string, string, string]; accent: string }> = [
  { palette: ["#161030", "#745ef5", "#58e0d1"], accent: "#ac98ff" },
  { palette: ["#2a0f1c", "#c2410c", "#ffb86b"], accent: "#ffe6a8" },
  { palette: ["#04202b", "#0f6b6e", "#6fe0c8"], accent: "#e2fff7" },
  { palette: ["#2a1530", "#c04a7a", "#ffb4a2"], accent: "#fff1c9" },
  { palette: ["#0c0a24", "#3b2a8f", "#9a7bff"], accent: "#ff7ad9" },
];

function sanitizeDisplayValue(val: unknown, depth = 0): unknown {
  if (depth > 5 || val == null) return val;
  if (typeof val === "string") {
    if (/^data:image\//i.test(val) && val.length > 120) {
      return `[Data URL · 约 ${Math.round((val.length * 0.75) / 1024)}KB]`;
    }
    if (val.length > 400) {
      return `${val.slice(0, 400)}… (${val.length} 字)`;
    }
    return val;
  }
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeDisplayValue(item, depth + 1));
  }
  if (isPlainObject(val)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = sanitizeDisplayValue(v, depth + 1);
    }
    return out;
  }
  return val;
}

function sanitizeDisplayRecord(rec: unknown): Record<string, unknown> | undefined {
  if (!isPlainObject(rec)) return undefined;
  return sanitizeDisplayValue(rec) as Record<string, unknown>;
}

function routerEventToStepPatch(ev: RouterEvent): {
  msg: string;
  event: StepSubEvent;
  inspect?: StepInspectDetails;
} | null {
  const msg = summarizeRouterEvent(ev);
  if (!msg) return null;
  const ts = clockNow();
  switch (ev.type) {
    case "route_start":
      return { msg, event: { ts, stage: "route", message: msg } };
    case "route_done":
      return {
        msg,
        event: { ts, stage: "route", message: msg, durationMs: Math.round(ev.step.durationMs) },
        inspect: { address: ev.step.primary },
      };
    case "compile_start":
      return {
        msg,
        event: { ts, stage: ev.isRepair ? "repair" : "compile", message: msg },
        inspect: { address: ev.address },
      };
    case "compile_attempt":
      return {
        msg,
        event: {
          ts,
          stage: ev.step.attempt > 1 ? "repair" : "compile",
          message:
            ev.step.status === "ready"
              ? `参数编译通过 (${ev.step.address})${ev.summary ? ` · ${ev.summary}` : ""}`
              : `校验未通过（第 ${ev.step.attempt} 次）：${ev.step.issues?.join("；") ?? ev.step.status}`,
          durationMs: Math.round(ev.step.durationMs),
        },
        inspect: {
          address: ev.step.address,
          ...(ev.step.rawPlaceholderInput
            ? { compiledInput: sanitizeDisplayRecord(ev.step.rawPlaceholderInput) }
            : {}),
        },
      };
    case "execute_start":
      return {
        msg,
        event: { ts, stage: "submit", message: msg },
        inspect: { address: ev.address },
      };
    case "execute_submitted":
      return {
        msg,
        event: { ts, stage: "submit", message: `已提交至 Mivo · taskId=${ev.taskId}` },
        inspect: { address: ev.address, taskId: ev.taskId },
      };
    case "execute_progress":
      return {
        msg,
        event: { ts, stage: "poll", message: msg },
        inspect: { address: ev.address, taskId: ev.taskId },
      };
    case "execute_done":
      return {
        msg,
        event: {
          ts,
          stage: ev.step.status === "succeeded" ? "output" : "error",
          message:
            ev.step.status === "succeeded"
              ? `远端执行完成 (${Math.round(ev.step.durationMs)}ms)`
              : `远端返回 ${ev.step.status}：${ev.step.error?.message ?? "未知错误"}`,
          durationMs: Math.round(ev.step.durationMs),
        },
        inspect: {
          address: ev.step.address,
          ...(ev.step.taskId ? { taskId: ev.step.taskId } : {}),
          ...(ev.step.error
            ? {
                error: {
                  code: ev.step.error.code,
                  httpStatus: ev.step.error.httpStatus,
                  message: ev.step.error.message,
                  hint: ev.step.error.hint,
                },
              }
            : {}),
        },
      };
    default:
      return null;
  }
}

function clockNow(): string {
  return new Date().toLocaleTimeString("zh-CN", { hour12: false });
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * 将相对路径（如预制素材 `/demo-assets/...`）或 `blob:` URL 转为 Data URL，
 * 以便公网 Vision LLM 与 Mivo 文件上传插件（mivoArtifactPlugin）无缝消费。
 */
async function ensurePortableMediaUrl(url: string, signal?: AbortSignal): Promise<string> {
  const trimmed = url.trim();
  if (!trimmed) return trimmed;
  if (/^data:/i.test(trimmed) || /^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const resp = await fetch(trimmed, { signal });
  if (!resp.ok) {
    throw new Error(`读取本地素材失败 (${resp.status}): ${trimmed}`);
  }
  const blob = await resp.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("无法将素材编码为 Data URL"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("读取素材失败"));
    reader.readAsDataURL(blob);
  });
}

function inferRatioLabel(asset: WorkflowAsset): string {
  if (asset.width && asset.height && asset.width > 0 && asset.height > 0) {
    const r = asset.width / asset.height;
    if (Math.abs(r - 1) < 0.08) return "1:1";
    if (Math.abs(r - 16 / 9) < 0.14) return "16:9";
    if (Math.abs(r - 9 / 16) < 0.08) return "9:16";
    if (Math.abs(r - 4 / 3) < 0.1) return "4:3";
    if (Math.abs(r - 3 / 4) < 0.08) return "3:4";
    if (r > 2) return "21:9";
  }
  return asset.kind === "video" ? "16:9" : "1:1";
}

function normalizeProtocolRelativeDeep(val: unknown, depth = 0): unknown {
  if (depth > 6 || val == null) return val;
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed.startsWith("//") ? `https:${trimmed}` : val;
  }
  if (Array.isArray(val)) {
    return val.map((item) => normalizeProtocolRelativeDeep(item, depth + 1));
  }
  if (isPlainObject(val)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = normalizeProtocolRelativeDeep(v, depth + 1);
    }
    return out;
  }
  return val;
}

function extractMivoExtraArtifacts(
  raw: unknown,
  fallbackKind: "image" | "video" | "audio" | "model3d",
): WorkflowAsset[] {
  const normalizedRaw = normalizeProtocolRelativeDeep(raw);
  const extracted = defaultExtractArtifacts(normalizedRaw, fallbackKind);
  const seen = new Set(extracted.map((a) => a.url));
  const out = [...extracted];

  // 专门展开 image.seedream-layer-separation 的 layerDecomposition.items[]
  if (isPlainObject(normalizedRaw)) {
    const ld = normalizedRaw.layerDecomposition ?? normalizedRaw.layer_decomposition;
    if (isPlainObject(ld) && Array.isArray(ld.items)) {
      for (let i = 0; i < ld.items.length; i++) {
        const item = ld.items[i];
        if (!isPlainObject(item)) continue;
        const url =
          (typeof item.url === "string" && item.url.trim()) ||
          (typeof item.uri === "string" && item.uri.trim()) ||
          "";
        if (!url || seen.has(url)) continue;
        seen.add(url);
        const layerName =
          (typeof item.name === "string" && item.name) ||
          (typeof item.label === "string" && item.label) ||
          `图层 #${i + 1}`;
        out.push({ kind: "image", url, label: layerName });
      }
    }
  }
  return out;
}

function toStudioArtifacts(
  nodeId: string,
  nodeTitle: string,
  capabilityLabel: string,
  assets: WorkflowAsset[],
  startIdx: number,
): ArtifactOutput[] {
  return assets.map((asset, idx) => {
    const swatch = ART_PALETTES[(startIdx + idx) % ART_PALETTES.length] ?? {
      palette: ["#161030", "#745ef5", "#58e0d1"] as [string, string, string],
      accent: "#ac98ff",
    };
    const ratio = inferRatioLabel(asset);
    const dims =
      asset.width && asset.height
        ? `${asset.width}×${asset.height}`
        : asset.kind === "model3d"
          ? "3D GLB"
          : undefined;
    const urlFileName = (() => {
      try {
        const pathname = new URL(asset.url).pathname;
        const base = pathname.split("/").pop();
        return base?.includes(".") ? decodeURIComponent(base) : undefined;
      } catch {
        return undefined;
      }
    })();

    return {
      id: crypto.randomUUID(),
      nodeId,
      title: asset.label
        ? `${nodeTitle} · ${asset.label}`
        : assets.length > 1
          ? `${nodeTitle} #${idx + 1}`
          : nodeTitle,
      kind: asset.kind,
      meta: [capabilityLabel, dims].filter(Boolean).join(" · "),
      ratio,
      createdAt: clockNow(),
      palette: swatch.palette,
      accent: swatch.accent,
      variantLabel: assets.length > 1 ? asset.label || `#${idx + 1}` : undefined,
      mediaUrl: asset.url,
      dimensions: dims,
      durationSec: asset.durationSec,
      fileName: urlFileName ?? (asset.kind === "model3d" ? `${nodeId}-${idx + 1}.glb` : undefined),
    };
  });
}

function formatLlmTextOutput(nodeTitle: string, model: string, output: NodeOutput): NodeTextOutput {
  if (output.fields && Object.keys(output.fields).length > 0) {
    const lines = Object.entries(output.fields).map(([k, v]) => {
      const valStr = typeof v === "string" ? v : JSON.stringify(v, null, 2);
      return `【${k}】\n${valStr}`;
    });
    return {
      title: nodeTitle,
      model,
      content: lines.join("\n\n"),
      createdAt: clockNow(),
    };
  }
  return {
    title: nodeTitle,
    model,
    content: output.text?.trim() || "(无文本输出)",
    createdAt: clockNow(),
  };
}

interface CachedRuntime {
  signature: string;
  executor: Executor;
  router: AigcRouter;
  routerLlm: BaseLlmClient;
  engine: AigcWorkflowEngine;
  llmModel: string;
}

function isSafeUpstreamParamRejection(err: RunResult["error"]): boolean {
  if (!err || typeof err !== "object" || !("acceptedByUpstream" in err)) return false;
  if (err.acceptedByUpstream !== false) return false;
  if (err.httpStatus !== undefined) {
    return err.httpStatus === 400 || err.httpStatus === 422;
  }
  return (
    err.code === "VALIDATION" || err.code === "UPSTREAM_REJECTED" || err.nextAction === "fix_input"
  );
}

/**
 * 为 router.run() 叠加「上游 HTTP 400/422 原样报错回灌自修（最多 maxRetries 次）」：
 * - 严格守住防双扣红线：仅当 acceptedByUpstream === false 且为 400/422 参数拒单时触发；
 * - 若未来升级到已内置 maxUpstreamRepairAttempts 的 @miragari/aigc-router，检测到原生已修则不重复重试。
 */
export function withUpstream400Repair(baseRouter: AigcRouter, maxRetries = 3): AigcRouter {
  return {
    catalog: baseRouter.catalog,
    uiCards: () => baseRouter.uiCards(),
    plan: (req) => baseRouter.plan(req),
    dispatch: (req) => baseRouter.dispatch(req),
    dispatchReplay: (address, input, opts) => baseRouter.dispatchReplay(address, input, opts),
    pollTask: (taskId, opts) => baseRouter.pollTask(taskId, opts),
    cancelTask: (taskId) => baseRouter.cancelTask(taskId),
    replay: (address, input, opts) => baseRouter.replay(address, input, opts),
    async run(req: RouterRequest): Promise<RunResult> {
      const history: Array<{ input: Record<string, unknown>; error: string }> = [];
      let currentReq: RouterRequest = req;

      for (let round = 0; round <= maxRetries; round += 1) {
        const res = await baseRouter.run(currentReq);
        if (res.status !== "failed" || req.signal?.aborted || round >= maxRetries) {
          return res;
        }
        // 若新版 @miragari/aigc-router 原生已执行过上游自修，不再外层重复叠加
        const nativeRepaired = res.trace.executionAttempts.some(
          (a) => (a as { upstreamRepairTriggered?: boolean }).upstreamRepairTriggered,
        );
        if (nativeRepaired || !isSafeUpstreamParamRejection(res.error)) {
          return res;
        }

        const errMsg = res.error?.message ?? "上游参数校验失败";
        const prevInput = res.plan?.placeholderInput ?? res.input ?? {};
        history.push({ input: prevInput, error: errMsg });

        const nextAttempt = round + 1;
        studioLog.warn(
          "router",
          `上游参数拒单（0 扣费），第 ${nextAttempt}/${maxRetries} 次回灌原样报错自修 [${res.address ?? req.target ?? "auto"}]：${errMsg}`,
          { meta: { address: res.address, attempt: nextAttempt, maxRetries } },
        );

        const roundsText = history
          .map(
            (h, idx) =>
              `### 第 ${idx + 1} 次上游拒单\n- 上次提交参数：\n\`\`\`json\n${JSON.stringify(h.input, null, 2)}\n\`\`\`\n- 上游原样报错：${h.error}`,
          )
          .join("\n\n");

        const repairHint = [
          `上游明确拒单未扣费，正在进行第 ${nextAttempt}/${maxRetries} 次参数自修复：`,
          roundsText,
          "请严格根据上游原样报错修正冲突或缺失字段（例如补齐必需的 width/height 联动字段、修正枚举值/分辨率或删除冲突参数），并保留所有占位符与创作意图。",
        ].join("\n");

        currentReq = {
          ...req,
          target: res.address ?? req.target,
          clientRequestId: req.clientRequestId
            ? `${req.clientRequestId}:ur${nextAttempt}`
            : undefined,
          compileHints: [req.compileHints, repairHint].filter(Boolean).join("\n\n"),
        };
      }

      return baseRouter.run(currentReq);
    },
  };
}

/**
 * 兜底压缩：仅当 Mivo 1600 预览图仍超过体积上限或极端大图无法直接上传时启用。
 */
async function compressImageBytesFallback(
  bytes: Uint8Array,
  mimeType: string,
  maxBytes: number,
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  if (bytes.byteLength <= maxBytes) return null;
  if (typeof document === "undefined" || typeof createImageBitmap !== "function") {
    return null;
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType || "image/png" });
  const bitmap = await createImageBitmap(blob);
  try {
    const scales = [1, 0.85, 0.7];
    const qualities = [0.9, 0.82, 0.72];
    let bestBlob: Blob = blob;

    for (const scale of scales) {
      const width = Math.max(64, Math.round(bitmap.width * scale));
      const height = Math.max(64, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(bitmap, 0, 0, width, height);

      for (const q of qualities) {
        const candidate = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), "image/jpeg", q),
        );
        if (!candidate) continue;
        if (candidate.size < bestBlob.size) bestBlob = candidate;
        if (candidate.size <= maxBytes) {
          return { bytes: new Uint8Array(await candidate.arrayBuffer()), mimeType: "image/jpeg" };
        }
      }
    }
    if (bestBlob.size < blob.size) {
      return { bytes: new Uint8Array(await bestBlob.arrayBuffer()), mimeType: "image/jpeg" };
    }
    return null;
  } finally {
    bitmap.close();
  }
}

let cachedRuntime: CachedRuntime | null = null;

let latestMivoConfig: MivoConnectionConfig | null = null;
let latestGrantListener: ((grant: MivoAuthGrant) => void) | undefined;

async function getOrCreateRuntime(
  mivo: MivoConnectionConfig,
  llm: LlmConnectionConfig,
  onMivoGrantRenewed?: (grant: MivoAuthGrant) => void,
): Promise<CachedRuntime> {
  if (!isMivoConfigured(mivo)) {
    throw new Error("请先在右上角「Keys」中点击「连接 Mivo」完成授权");
  }
  if (!isLlmConfigured(llm)) {
    throw new Error("请先在右上角「Keys」中配置自定义 LLM（URL、API Key 与 Model ID）");
  }

  latestMivoConfig = mivo;
  latestGrantListener = onMivoGrantRenewed;

  const mivoBaseUrl = resolveMivoApiBaseUrl(mivo);
  // 触发前置续签检查，确保启动运行时即持有最新有效 Key
  await ensureValidMivoApiKey({
    getConfig: () => latestMivoConfig ?? mivo,
    persistGrant: (grant) => {
      latestMivoConfig = {
        ...(latestMivoConfig ?? mivo),
        origin: grant.origin,
        apiKey: grant.key.apiKey,
        ticket: grant.ticket,
        key: grant.key,
      };
      latestGrantListener?.(grant);
    },
  });

  const llmBaseUrl = normalizeLlmBaseUrl(llm.baseUrl);
  const llmApiKey = llm.apiKey.trim();
  const llmModel = llm.modelId.trim();

  const signature = JSON.stringify([
    mivoBaseUrl,
    mivo.signOutputUrls,
    mivo.ticket ? "oauth" : mivo.apiKey.trim(),
    llmBaseUrl,
    llmApiKey,
    llmModel,
  ]);

  if (cachedRuntime && cachedRuntime.signature === signature) {
    return cachedRuntime;
  }

  if (cachedRuntime) {
    try {
      cachedRuntime.engine.stop();
      cachedRuntime.executor.stop();
    } catch {
      // ignore teardown errors
    }
    cachedRuntime = null;
  }

  /**
   * 前置素材直通插件：当输入 URL 是从 Mivo 资产库选取并签名过的 URL 时，
   * 直接还原为原始 24 位 Mivo fileId，避免下游 mivoArtifactPlugin 再次下载并重复上传。
   */
  function mivoKnownFileIdPlugin(): ArtifactHooks {
    const rewrite = (val: unknown): unknown => {
      if (typeof val === "string") {
        return lookupMivoFileIdByUrl(val) ?? val;
      }
      if (Array.isArray(val)) {
        return val.map(rewrite);
      }
      if (isPlainObject(val)) {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(val)) {
          out[k] = rewrite(v);
        }
        return out;
      }
      return val;
    };
    return {
      resolveInput(input, ctx) {
        if (ctx.driver !== MIVO_DRIVER_NAME) return input;
        return rewrite(input);
      },
    };
  }

  // 动态密钥提供器：每次执行/上传/签名自动走静默续签窗口检查
  const dynamicMivoSecrets = async (name: string): Promise<string | undefined> => {
    if (name !== "MIVO_API_KEY") return undefined;
    return ensureValidMivoApiKey({
      getConfig: () => latestMivoConfig ?? mivo,
      persistGrant: (grant) => {
        latestMivoConfig = {
          ...(latestMivoConfig ?? mivo),
          origin: grant.origin,
          apiKey: grant.key.apiKey,
          ticket: grant.ticket,
          key: grant.key,
        };
        latestGrantListener?.(grant);
      },
    });
  };

  const executor = await createExecutor(
    {
      store: new MemoryStore(),
      secrets: dynamicMivoSecrets,
      fetch: studioFetch,
      config: {
        BASE_URL: mivoBaseUrl,
      },
      drivers: [mivoDriver({ fetch: studioFetch })],
      artifacts: [
        mivoKnownFileIdPlugin(),
        mivoArtifactPlugin({
          secrets: dynamicMivoSecrets,
          fetch: studioFetch,
          signOutputUrls: mivo.signOutputUrls,
          maxInputImageBytes: DEFAULT_MIVO_MAX_INPUT_IMAGE_BYTES,
          checkRemoteImageSize: true,
          normalizeOversizedOutputImages: true,
          getKnownFileSize: lookupMivoFileSizeById,
          compressOversizedImage: compressImageBytesFallback,
          onImageNormalized: (info) => {
            const stageLabel = info.stage === "output" ? "产物图片" : "输入图片";
            studioLog.info(
              "mivo",
              `${stageLabel}超过 6MB，已通过 Mivo 1600 预览图重新入库 [${info.capabilityId}]：${(info.originalBytes / 1024 / 1024).toFixed(2)}MB → ${(info.compactBytes / 1024 / 1024).toFixed(2)}MB (${info.originalFileId} → ${info.compactFileId})`,
              { meta: { ...info } },
            );
          },
        }),
      ],
    },
    [...MIVO_CAPABILITIES],
  );

  const routerLlm = openaiCompatibleLlm({
    baseURL: llmBaseUrl,
    apiKey: llmApiKey,
    model: llmModel,
    fetch: studioFetch,
  });

  const visionLlm = openaiVisionLlm({
    baseURL: llmBaseUrl,
    apiKey: llmApiKey,
    model: llmModel,
    fetch: studioFetch,
  });

  studioLog.info("workflow", "已初始化真实执行引擎（已绑定浏览器安全 fetch）", {
    meta: {
      mivoBaseUrl,
      llmBaseUrl,
      llmModel,
      capabilities: MIVO_CAPABILITIES.length,
    },
  });

  const baseRouter = createRouter({
    executor,
    llm: routerLlm,
    capabilities: MIVO_CAPABILITIES,
    policy: {
      // 本地 Schema 自修复 + 上游 400 自修复均放宽至 3 次，提升复杂多步工作流成功率
      maxRepairAttempts: 3,
      // 视频/3D 能力（如 Seedance 2.5 / Kling / Meshy）在 Mivo 上常需 3~10 分钟，放宽默认等待上限至 12 分钟
      defaultWaitTimeoutMs: 12 * 60_000,
    },
  });
  const router = withUpstream400Repair(baseRouter, 3);

  const engine = createWorkflowEngine({
    router,
    llm: visionLlm,
    runStore: new MemoryRunStore(),
    taskStore: new MemoryStore(),
    maxConcurrency: 4,
    workflows: WORKFLOW_PRESETS.map((w) => w.spec),
  });

  await engine.start();

  cachedRuntime = { signature, executor, router, routerLlm, engine, llmModel };
  return cachedRuntime;
}

const PLANNER_HINTS =
  "优先使用已注册的 Mivo 能力；独立主体的出图尽量设计为并行分支；核心节点（llm/generate）控制在 2~6 个；所有节点 title 与 slot label 使用简洁中文。";

async function classifyMultiStepIntent(
  llm: BaseLlmClient,
  prompt: string,
  assetCount: number,
  signal: AbortSignal,
): Promise<{ mode: "single" | "workflow"; reason: string }> {
  const trimmed = prompt.trim();
  if (!trimmed) {
    return { mode: "single", reason: "空描述默认走单步处理" };
  }
  const t0 = performance.now();
  try {
    const res = await llm.complete({
      system: [
        "你是 AIGC 任务形态判别器，只负责判断用户意图适合单步生成（single）还是多步工作流 DAG（workflow）。",
        "满足以下任一特征即判为 workflow：",
        "1) 含明显先后或多阶段动作（如「先……再……然后……」「生成 A，再生成 B，再把它们合成/拍成视频」）；",
        "2) 需要先生成多个独立素材/主体/视角，再进行融合、图生视频、抠图、超清或转 3D 等后续加工；",
        "3) 需要先写分镜/脚本/策划再生成多张图或多段视频。",
        "单一画面生图、单段纯文生视频、单次改图/抠图/超清/转 3D 判为 single。",
        '严格仅输出 JSON：{"mode":"single"|"workflow","reason":"不超过30字的中文理由"}',
      ].join("\n"),
      messages: [
        {
          role: "user",
          content: `用户描述：${trimmed}\n已附带参考素材数：${assetCount}`,
        },
      ],
      jsonMode: true,
      temperature: 0,
      signal,
    });
    const cleaned = res.text
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "");
    const parsed = JSON.parse(cleaned) as { mode?: string; reason?: string };
    const mode = parsed.mode === "workflow" ? "workflow" : "single";
    const reason =
      typeof parsed.reason === "string" && parsed.reason.trim()
        ? parsed.reason.trim()
        : mode === "workflow"
          ? "检测到多步串联/并行创作意图"
          : "属于单步生成需求";
    studioLog.info("router", `意图形态判别：${mode}（${reason}）`, {
      durationMs: performance.now() - t0,
      meta: { mode, reason },
    });
    return { mode, reason };
  } catch (err) {
    studioLog.warn("router", "意图形态判别失败，自动降级为单步智能路由", {
      durationMs: performance.now() - t0,
      meta: { error: err instanceof Error ? err.message : String(err) },
    });
    return { mode: "single", reason: "判别失败，降级为单步路由" };
  }
}

function makeSlotRefOptionalDeep(val: unknown, slotNames: Set<string>): unknown {
  if (typeof val === "string") {
    let next = val;
    for (const name of slotNames) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      next = next.replace(
        new RegExp(`\\{\\{\\s*start\\.slots\\.${escaped}\\s*\\}\\}`, "g"),
        `{{start.slots.${name}?}}`,
      );
    }
    return next;
  }
  if (Array.isArray(val)) {
    return val.map((item) => makeSlotRefOptionalDeep(item, slotNames));
  }
  if (isPlainObject(val)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = makeSlotRefOptionalDeep(v, slotNames);
    }
    return out;
  }
  return val;
}

/**
 * 规范化动态规划出的 WorkflowSpec 与 initialSlots，防止 Planner 漏填必填 choice/number/boolean/text
 * 或幻觉出用户未提供的必填图片槽位导致 `x-workflow` submit 阶段拒单。
 */
export function normalizePlannedWorkflowSlots(
  rawSpec: WorkflowSpec,
  rawInitialSlots: Record<string, SlotInputValue | undefined> | undefined,
  originalPrompt: string,
  wfAssets: WorkflowAsset[] = [],
): { spec: WorkflowSpec; initialSlots: Record<string, SlotInputValue>; repaired: string[] } {
  const spec = structuredClone(rawSpec);
  const initialSlots: Record<string, SlotInputValue> = {};
  if (rawInitialSlots) {
    for (const [k, v] of Object.entries(rawInitialSlots)) {
      if (v !== undefined) {
        initialSlots[k] = structuredClone(v);
      }
    }
  }

  const repaired: string[] = [];
  const unusedAssets = [...wfAssets];
  const promptFallback = originalPrompt.trim() || "请按需求生成";

  for (const slot of spec.slots) {
    const cur = initialSlots[slot.name];
    if (slot.kind === "text") {
      if (typeof cur !== "string" || !cur.trim()) {
        const def =
          typeof slot.default === "string" && slot.default.trim() ? slot.default : promptFallback;
        initialSlots[slot.name] = def;
        repaired.push(`${slot.name}=text`);
      }
    } else if (slot.kind === "choice") {
      const options = (slot.options ?? [])
        .map((o) => (typeof o === "string" ? o : o.value))
        .filter(Boolean);
      const validCur = typeof cur === "string" && (options.length === 0 || options.includes(cur));
      if (!validCur) {
        const def =
          typeof slot.default === "string" &&
          (options.length === 0 || options.includes(slot.default))
            ? slot.default
            : options[0];
        if (def !== undefined) {
          initialSlots[slot.name] = def;
          repaired.push(`${slot.name}=${def}`);
        }
      }
    } else if (slot.kind === "number") {
      if (typeof cur !== "number" || !Number.isFinite(cur)) {
        const def =
          typeof slot.default === "number" && Number.isFinite(slot.default) ? slot.default : 1;
        initialSlots[slot.name] = def;
        repaired.push(`${slot.name}=${def}`);
      }
    } else if (slot.kind === "boolean") {
      if (typeof cur !== "boolean") {
        const def = typeof slot.default === "boolean" ? slot.default : false;
        initialSlots[slot.name] = def;
        repaired.push(`${slot.name}=${String(def)}`);
      }
    } else if (
      slot.kind === "image" ||
      slot.kind === "video" ||
      slot.kind === "audio" ||
      slot.kind === "model3d"
    ) {
      if (cur === undefined && unusedAssets.length > 0) {
        const matchIdx = unusedAssets.findIndex((a) => a.kind === slot.kind);
        const pickIdx = matchIdx >= 0 ? matchIdx : 0;
        const [picked] = unusedAssets.splice(pickIdx, 1);
        if (picked) {
          initialSlots[slot.name] = picked;
          repaired.push(`${slot.name}=asset`);
        }
      }
    }
  }

  // 二次通过官方 resolveSlotInputs 核验：对仍缺失且用户未提供的媒体槽位自动降级为可选，防止提交直接拒单
  const check = resolveSlotInputs(spec, initialSlots);
  if (!check.valid && check.missing.length > 0) {
    const optionalized = new Set<string>();
    for (const m of check.missing) {
      const targetSlot = spec.slots.find((s) => s.name === m.slotName);
      if (!targetSlot) continue;
      if (targetSlot.kind === "text") {
        initialSlots[targetSlot.name] = promptFallback;
        repaired.push(`${targetSlot.name}=fallback-text`);
      } else {
        targetSlot.required = false;
        delete initialSlots[targetSlot.name];
        optionalized.add(targetSlot.name);
        repaired.push(`${targetSlot.name}->optional`);
      }
    }
    if (optionalized.size > 0) {
      spec.nodes = makeSlotRefOptionalDeep(spec.nodes, optionalized) as WorkflowSpec["nodes"];
    }
  }

  return { spec, initialSlots, repaired };
}

async function prepareWorkflowAssets(
  assets: AttachedAsset[],
  signal: AbortSignal,
): Promise<WorkflowAsset[]> {
  return Promise.all(
    assets.map(async (a, idx) => {
      if (a.mivoFileId) {
        rememberMivoFileIdForUrl(a.previewUrl, a.mivoFileId);
      }
      const url = await ensurePortableMediaUrl(a.previewUrl, signal);
      if (a.mivoFileId) {
        rememberMivoFileIdForUrl(url, a.mivoFileId);
      }
      return {
        kind: "image" as const,
        url,
        label: a.name || `参考图 ${idx + 1}`,
      };
    }),
  );
}

function summarizeRouterEvent(ev: RouterEvent): string | null {
  switch (ev.type) {
    case "route_start":
      return "正在为当前任务选择最合适的 Mivo 能力…";
    case "route_done":
      return `已选定能力 ${ev.step.primary}${ev.step.reason ? ` · ${ev.step.reason}` : ""}`;
    case "compile_start":
      return ev.isRepair
        ? `参数校验自修（第 ${ev.attempt} 次）→ ${ev.address}`
        : `正在编译 ${ev.address} 协议参数…`;
    case "compile_attempt":
      return ev.step.status === "ready"
        ? `参数校验通过：${ev.summary ?? ev.step.address}`
        : `参数检查：${ev.step.status}${ev.step.issues?.length ? ` (${ev.step.issues[0]})` : ""}`;
    case "execute_start":
      return `提交任务至 Mivo (${ev.address})…`;
    case "execute_submitted":
      return `已入队 Mivo 任务 ${ev.taskId.slice(0, 12)}…`;
    case "execute_progress":
      return `Mivo 轮询状态：${ev.status}${ev.progress !== undefined ? ` (${Math.round(ev.progress * 100)}%)` : ""}`;
    case "execute_done":
      return `执行结束：${ev.step.status}（${Math.round(ev.step.durationMs)}ms）`;
    default:
      return null;
  }
}

/** 单步编译默认附带的提示：界面选的参数与默认模型版本冲突时，自动改用支持该参数的版本。 */
const BASE_COMPILE_HINT =
  "界面上用户选择的参数若与默认模型版本不兼容（例如 GIF/帧数/特定画幅/分辨率仅部分版本支持），请自行改用支持这些参数的最接近的模型版本并返回 ready；只有缺少必填素材时才返回 need_input。";

/** 第一次仍返回 need_input 后的重试提示：禁止再提问，必须给出可执行方案。 */
const AUTO_RESOLVE_HINT =
  "上一次编译因参数冲突返回了 need_input。现在不要再向用户提问：请在保持用户核心意图（提示词、素材、关键参数）不变的前提下，自动选择一个可行方案（切换模型版本，或对不兼容的次要参数取最接近的可用值）并返回 status=ready。";

function compileHintsFor(extra?: string): string {
  return [BASE_COMPILE_HINT, extra].filter(Boolean).join("\n");
}

export async function executeRealStudioRun(
  input: {
    prompt: string;
    target: TargetSelection;
    params: Record<string, string>;
    assets: AttachedAsset[];
    slotAssets: FilledSlotAsset[];
    autoWorkflow?: AutoWorkflowConfig;
    forceSingleStep?: boolean;
    mivo: MivoConnectionConfig;
    llm: LlmConnectionConfig;
    onMivoGrantRenewed?: (grant: MivoAuthGrant) => void;
  },
  cb: RealExecutionCallbacks,
  signal: AbortSignal,
): Promise<void> {
  const runtime = await getOrCreateRuntime(input.mivo, input.llm, input.onMivoGrantRenewed);
  const { target } = input;

  // ── 路径 A：工作流执行（@miragari/aigc-workflow WorkflowEngine） ──
  if (target.type === "workflow") {
    const workflowId = target.id;
    const wf = WORKFLOW_PRESETS.find((w) => w.id === workflowId);
    if (!wf) throw new Error(`未找到工作流：${workflowId}`);

    const nodes = wf.nodes.map((n) => ({ ...n, status: "queued" as const }));
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    cb.onDagInit(wf.name, nodes, wf.edges);
    cb.onStatus("planning", `准备素材并启动「${wf.name}」…`);
    cb.onNodePatch("start", { status: "running" });

    // 1. 构建 WorkflowSpec.slots 值（将相对路径预制素材转为 Data URL）
    const slotPayload: Record<string, SlotInputValue | undefined> = {};
    for (const [k, v] of Object.entries(input.params)) {
      // 下拉选项的展示名 → 实际注入值（如「装备图标」→ 一大段分类说明）
      const mapped = wf.inputOptions?.find((o) => o.key === k)?.valueMap?.[v];
      slotPayload[k] = mapped ?? v;
    }
    if (wf.spec.slots.some((s) => s.name === "prompt")) {
      slotPayload.prompt = input.prompt.trim();
    }
    for (const sa of input.slotAssets) {
      if (sa.mivoFileId) {
        rememberMivoFileIdForUrl(sa.url, sa.mivoFileId);
      }
      const portableUrl = await ensurePortableMediaUrl(sa.url, signal);
      if (sa.mivoFileId) {
        rememberMivoFileIdForUrl(portableUrl, sa.mivoFileId);
      }
      slotPayload[sa.slotKey] = {
        kind: sa.mediaKind,
        url: portableUrl,
        label: sa.name,
      };
    }

    cb.onNodePatch("start", { status: "succeeded", elapsedMs: 12 });
    cb.onStepUpsert({
      id: "step-start",
      nodeId: "start",
      title: "输入素材与参数就绪",
      tag: wf.sourcePlatform ?? "WORKFLOW",
      status: "succeeded",
      detail:
        input.slotAssets.length > 0
          ? `已加载 ${input.slotAssets.length} 项素材与 ${Object.keys(input.params).length} 项配置`
          : "已加载文本创意与参数配置",
    });

    await runWorkflowSpecWithCallbacks(runtime, wf.spec, wf.name, nodeMap, cb, signal, {
      slots: slotPayload,
    });
    return;
  }

  // ── 路径 A2：智能路由开启「多步自动造流」时的意图形态判别与动态规划 ──
  if (
    ENABLE_AUTO_WORKFLOW_PLANNING &&
    target.type === "auto" &&
    input.autoWorkflow?.enabled &&
    !input.forceSingleStep &&
    input.prompt.trim().length > 0
  ) {
    cb.onStatus("planning", "正在分析需求复杂度（单步 / 多步工作流）…");
    cb.onDagInit(
      "智能意图分析",
      [
        { id: "start", kind: "start", title: "输入", col: 0, status: "succeeded", elapsedMs: 4 },
        {
          id: "plan",
          kind: "llm",
          title: "多步工作流判别与规划",
          mediaKind: "llm",
          col: 1,
          status: "running",
        },
        { id: "end", kind: "end", title: "产物", col: 2, status: "queued" },
      ],
      [
        { id: "p1", from: "start", to: "plan" },
        { id: "p2", from: "plan", to: "end" },
      ],
    );
    cb.onStepUpsert({
      id: "step-plan",
      nodeId: "plan",
      title: "分析任务形态",
      tag: runtime.llmModel,
      status: "running",
      detail: "判断是否需要拆解为多步工作流 DAG…",
    });

    const decision = await classifyMultiStepIntent(
      runtime.routerLlm,
      input.prompt,
      input.assets.length,
      signal,
    );

    if (decision.mode === "workflow") {
      const tPlan = performance.now();
      cb.onStatus("planning", "检测到多步需求 · 正在自动编排工作流 DAG…");
      cb.onStepUpsert({
        id: "step-plan",
        nodeId: "plan",
        title: "自动规划多步工作流",
        tag: runtime.llmModel,
        status: "running",
        detail: `${decision.reason} · 正在调用 Workflow Planner 编排节点与依赖…`,
      });

      const wfAssets = await prepareWorkflowAssets(input.assets, signal);
      const planned = await runtime.engine.plan({
        intent: input.prompt.trim(),
        ...(wfAssets.length > 0 ? { assets: wfAssets } : {}),
        plannerHints: PLANNER_HINTS,
        signal,
        onEvent: (ev) => {
          if (ev.type === "plan_attempt") {
            studioLog.info("workflow", `动态规划尝试 #${ev.trace.attempt}: ${ev.trace.status}`, {
              durationMs: ev.trace.durationMs,
              meta: { issues: ev.trace.issues },
            });
          }
        },
      });

      if (planned.status === "ready") {
        const planMs = Math.round(performance.now() - tPlan);
        const normalized = normalizePlannedWorkflowSlots(
          planned.spec,
          planned.initialSlots,
          input.prompt,
          wfAssets,
        );
        const derived = deriveDagDisplay(normalized.spec);
        const nodes = derived.nodes.map((n) =>
          n.id === "start" ? { ...n, status: "succeeded" as const, elapsedMs: 6 } : n,
        );
        const wfName = normalized.spec.meta.name?.trim() || "动态规划工作流";
        const workNodes = nodes.filter((n) => n.kind !== "start" && n.kind !== "end");

        const draft: PlannedWorkflowDraft = {
          spec: normalized.spec,
          summary: planned.summary || decision.reason,
          initialSlots: normalized.initialSlots,
          originalPrompt: input.prompt,
          assets: input.assets,
          params: input.params,
        };

        studioLog.info("workflow", `动态工作流规划完成：${wfName}（${workNodes.length} 步）`, {
          durationMs: planMs,
          meta: {
            workflowId: normalized.spec.meta.id,
            nodes: workNodes.map((n) => `${n.id}:${n.kind}:${n.title}`),
            executionMode: input.autoWorkflow.executionMode,
            ...(normalized.repaired.length > 0 ? { repairedSlots: normalized.repaired } : {}),
          },
        });

        cb.onDagInit(wfName, nodes, derived.edges);
        cb.onPlanReady?.(draft);
        cb.onStepUpsert({
          id: "step-plan",
          nodeId: "start",
          title: `已生成 ${workNodes.length} 步工作流 · ${wfName}`,
          tag: "AUTO WORKFLOW",
          status: "succeeded",
          latencyMs: planMs,
          detail: draft.summary,
        });

        if (input.autoWorkflow.executionMode === "confirm") {
          cb.onStatus("awaiting_confirm", `已规划 ${workNodes.length} 步工作流 · 请确认后执行`);
          return;
        }

        // 自动执行模式：规划完成后直接启动真实 DAG 执行
        const nodeMap = new Map(nodes.map((n) => [n.id, n]));
        await runWorkflowSpecWithCallbacks(runtime, normalized.spec, wfName, nodeMap, cb, signal, {
          slots: normalized.initialSlots,
        });
        return;
      }

      studioLog.warn("workflow", `动态造流未通过校验，降级为单步路由：${planned.message}`, {
        meta: { issues: planned.issues },
      });
      cb.onStepUpsert({
        id: "step-plan",
        nodeId: "route",
        title: "动态造流降级为单步智能路由",
        tag: "FALLBACK",
        status: "succeeded",
        detail: planned.message,
      });
    } else {
      cb.onStepUpsert({
        id: "step-plan",
        nodeId: "route",
        title: "已识别为单步创作",
        tag: "SINGLE STEP",
        status: "succeeded",
        detail: decision.reason,
      });
    }
  }

  // ── 路径 B：单模型直连或智能路由（@miragari/aigc-router） ──
  const cap =
    target.type === "capability" ? CAPABILITY_PRESETS.find((c) => c.id === target.id) : undefined;

  const isSingleCap = Boolean(cap);
  const title = cap ? cap.name : "Mivo 智能路由";
  const genNodeId = "gen_single";
  const dagNodes: DagDisplayNode[] = [
    { id: "start", kind: "start", title: "输入", col: 0, status: "succeeded", elapsedMs: 4 },
    {
      id: "route",
      kind: "llm",
      title: isSingleCap ? "参数编译" : "智能路由与编译",
      mediaKind: "llm",
      col: 1,
      status: "running",
    },
    {
      id: genNodeId,
      kind: "generate",
      title: cap?.name ?? "Mivo 执行",
      capabilityId: cap?.id,
      mediaKind: cap?.mediaKind ?? "image",
      col: 2,
      status: "queued",
    },
    { id: "end", kind: "end", title: "产物", col: 3, status: "queued" },
  ];
  const dagEdges: DagDisplayEdge[] = [
    { id: "s1", from: "start", to: "route" },
    { id: "s2", from: "route", to: genNodeId },
    { id: "s3", from: genNodeId, to: "end" },
  ];

  cb.onDagInit(title, dagNodes, dagEdges);
  cb.onStatus(
    "planning",
    isSingleCap ? `正在编译 ${cap?.name} 参数…` : "正在从 16 项 Mivo 能力中智能路由…",
  );
  cb.onStepUpsert({
    id: "step-route",
    nodeId: "route",
    title: isSingleCap ? `编译 ${cap?.name} 参数` : "智能意图路由",
    tag: runtime.llmModel,
    status: "running",
  });

  const routerAssets: InputAsset[] = await Promise.all(
    input.assets.map(async (a, idx) => {
      if (a.mivoFileId) {
        rememberMivoFileIdForUrl(a.previewUrl, a.mivoFileId);
      }
      const url = await ensurePortableMediaUrl(a.previewUrl, signal);
      if (a.mivoFileId) {
        rememberMivoFileIdForUrl(url, a.mivoFileId);
      }
      return {
        kind: "image" as const,
        url,
        roleHint: `参考图 ${idx + 1}`,
        label: a.name,
      };
    }),
  );

  const paramEntries = Object.entries(input.params).filter(([, v]) => v !== "");
  const paramSuffix =
    paramEntries.length > 0
      ? `\n\n参数要求：${paramEntries.map(([k, v]) => `${k}=${v}`).join(", ")}`
      : "";
  const intent = `${input.prompt.trim() || "基于参考图执行能力处理"}${paramSuffix}`;

  let resolvedCapId = cap?.id;
  let routeDone = false;
  let artCounter = 0;

  studioLog.info("router", `开始单步执行：${title}`, {
    meta: {
      target: cap?.id ?? "auto",
      assetCount: routerAssets.length,
      intentPreview: intent.slice(0, 120),
    },
  });

  const runOnce = (extraHint?: string) =>
    runtime.router.run({
      intent,
      prompt: input.prompt.trim() || undefined,
      target: cap?.id,
      assets: routerAssets.length > 0 ? routerAssets : undefined,
      signal,
      onEvent: (ev) => {
        const patch = routerEventToStepPatch(ev);
        const msg = patch?.msg ?? summarizeRouterEvent(ev);
        if (msg) {
          studioLog.info("router", msg, { meta: { eventType: ev.type } });
        }
        if (ev.type === "route_done") {
          resolvedCapId = ev.step.primary.split("#")[0];
          cb.onNodePatch(genNodeId, {
            capabilityId: resolvedCapId,
            mediaKind: mediaKindForCapabilityId(resolvedCapId),
            title:
              CAPABILITY_PRESETS.find((c) => c.id === resolvedCapId)?.name ??
              resolvedCapId ??
              "Mivo 执行",
          });
          if (patch) {
            cb.onStepUpsert({
              id: "step-route",
              nodeId: "route",
              title: isSingleCap ? `编译 ${cap?.name} 参数` : "智能意图路由",
              tag: runtime.llmModel,
              status: "running",
              detail: patch.msg,
              events: [patch.event],
              ...(patch.inspect ? { inspect: patch.inspect } : {}),
            });
          }
        }
        if (ev.type === "compile_attempt" && ev.step.status !== "ready" && patch) {
          cb.onStepUpsert({
            id: "step-route",
            nodeId: "route",
            title: isSingleCap ? `编译 ${cap?.name} 参数` : "智能意图路由",
            tag: runtime.llmModel,
            status: "running",
            detail: patch.msg,
            events: [patch.event],
            ...(patch.inspect ? { inspect: patch.inspect } : {}),
          });
        }
        if (ev.type === "compile_attempt" && ev.step.status === "ready") {
          routeDone = true;
          cb.onNodePatch("route", {
            status: "succeeded",
            elapsedMs: Math.round(ev.step.durationMs),
          });
          cb.onStepUpsert({
            id: "step-route",
            nodeId: "route",
            title: `参数编译完成 · ${ev.step.address}`,
            tag: runtime.llmModel,
            status: "succeeded",
            latencyMs: Math.round(ev.step.durationMs),
            detail: ev.summary,
            ...(patch ? { events: [patch.event], inspect: patch.inspect } : {}),
          });
          cb.onTextOutput("route", {
            title: `路由与编译结果 (${ev.step.address})`,
            model: runtime.llmModel,
            content: [
              ev.summary ? `摘要：${ev.summary}` : "",
              ev.step.rawPlaceholderInput
                ? `编译参数：\n${JSON.stringify(ev.step.rawPlaceholderInput, null, 2)}`
                : "",
            ]
              .filter(Boolean)
              .join("\n\n"),
            createdAt: clockNow(),
          });
        }
        if (
          ev.type === "execute_start" ||
          ev.type === "execute_submitted" ||
          ev.type === "execute_progress" ||
          ev.type === "execute_done"
        ) {
          cb.onStatus("running", msg ?? `正在执行 ${resolvedCapId ?? "Mivo"}…`);
          cb.onNodePatch(genNodeId, { status: "running" });
          cb.onStepUpsert({
            id: `step-${genNodeId}`,
            nodeId: genNodeId,
            title: CAPABILITY_PRESETS.find((c) => c.id === resolvedCapId)?.name ?? title,
            tag: resolvedCapId ?? "MIVO",
            status: "running",
            detail: msg ?? undefined,
            ...(patch ? { events: [patch.event], inspect: patch.inspect } : {}),
          });
        }
      },
      ...(compileHintsFor(extraHint) ? { compileHints: compileHintsFor(extraHint) } : {}),
    });

  let runResult = await runOnce();
  // 路由 LLM 判定「用户指定的参数违反模型限制」时会返回 need_input 而不是自修。
  // 如果缺的不是素材（只是参数/版本冲突），自动让它改选可行方案并重试一次，而不是直接让用户重来。
  if (
    runResult.status === "need_input" &&
    (runResult.needInput?.missing ?? []).every((m) => m.kind === "text" || m.kind === "choice") &&
    !signal.aborted
  ) {
    studioLog.warn("router", "参数与模型版本冲突，自动调整后重试一次", {
      meta: { question: runResult.needInput?.summary },
    });
    runResult = await runOnce(AUTO_RESOLVE_HINT);
  }

  if (runResult.status === "succeeded") {
    const mediaKind = mediaKindForCapabilityId(resolvedCapId ?? runResult.address?.split("#")[0]);
    const fallbackKind =
      mediaKind === "video" || mediaKind === "model3d" || mediaKind === "audio"
        ? mediaKind
        : "image";
    const assets = extractMivoExtraArtifacts(runResult.task?.result, fallbackKind);
    const totalMs = Math.round(runResult.trace.totalDurationMs);

    studioLog.info(
      "mivo",
      `单步产物提取完成：${assets.length} 项 (${runResult.address ?? resolvedCapId})`,
      {
        durationMs: totalMs,
        meta: {
          address: runResult.address,
          assetCount: assets.length,
          assetUrls: assets.map((a) => `${a.kind}:${a.url.slice(0, 80)}`),
          resultKeys: isPlainObject(runResult.task?.result)
            ? Object.keys(runResult.task.result)
            : typeof runResult.task?.result,
        },
      },
    );

    const compiledAddress = runResult.address;
    const compiledInput = runResult.input;
    const canPinSingle = Boolean(compiledAddress && compiledInput && isPlainObject(compiledInput));
    if (canPinSingle && compiledAddress && compiledInput) {
      cb.onSingleStepCompiled?.({
        address: compiledAddress,
        input: structuredClone(compiledInput),
        pinned: false,
        summary: runResult.summary,
      });
    }

    cb.onNodePatch("route", { status: "succeeded" });
    cb.onNodePatch(genNodeId, {
      status: "succeeded",
      elapsedMs: totalMs,
      ...(canPinSingle ? { pinnable: true } : {}),
    });
    cb.onStepUpsert({
      id: `step-${genNodeId}`,
      nodeId: genNodeId,
      title: CAPABILITY_PRESETS.find((c) => c.id === resolvedCapId)?.name ?? title,
      tag: runResult.address ?? resolvedCapId ?? "MIVO",
      status: "succeeded",
      latencyMs: totalMs,
      detail: `成功产出 ${assets.length} 项真实结果`,
      inspect: {
        address: runResult.address ?? resolvedCapId,
        ...(runResult.taskId ? { taskId: runResult.taskId } : {}),
        ...(compiledInput ? { compiledInput: sanitizeDisplayRecord(compiledInput) } : {}),
        artifactCount: assets.length,
      },
    });

    for (const art of toStudioArtifacts(
      genNodeId,
      CAPABILITY_PRESETS.find((c) => c.id === resolvedCapId)?.name ?? title,
      runResult.address ?? resolvedCapId ?? "Mivo",
      assets,
      artCounter,
    )) {
      artCounter += 1;
      cb.onArtifact(art);
    }

    cb.onNodePatch("end", { status: "succeeded", elapsedMs: 4 });
    cb.onStatus("succeeded", "真实调用完成");
    return;
  }

  if (runResult.status === "unknown") {
    cb.onNodePatch(genNodeId, { status: "unknown" });
    cb.onStepUpsert({
      id: `step-${genNodeId}`,
      nodeId: genNodeId,
      title: "上游状态不明 · 已熔断防双扣",
      tag: "UNKNOWN GUARD",
      status: "unknown",
      detail: runResult.error?.message ?? "请先核对 Mivo 平台记录后再人工放行",
    });
    cb.onStatus("unknown", "结果不明 · 已熔断防双扣");
    return;
  }

  if (runResult.status === "need_input") {
    const questions =
      runResult.needInput?.missing.map((m) => m.question).join("；") || runResult.summary;
    cb.onNodePatch("route", { status: "failed" });
    cb.onStepUpsert({
      id: "step-route",
      nodeId: "route",
      title: "需要补充必要素材或参数",
      tag: "NEED INPUT",
      status: "failed",
      detail: questions,
    });
    cb.onStatus("failed", questions || "缺少必要参数");
    return;
  }

  const errMsg = runResult.error?.message || "Mivo 执行失败";
  studioLog.error("router", `单步执行失败：${errMsg}`, {
    meta: {
      status: runResult.status,
      stage: routeDone ? "execute" : "route",
      address: runResult.address,
      error: runResult.error,
    },
  });
  if (!routeDone) {
    cb.onNodePatch("route", { status: "failed" });
    cb.onStepUpsert({
      id: "step-route",
      nodeId: "route",
      title: isSingleCap ? `编译 ${cap?.name} 参数失败` : "智能意图路由失败",
      tag: "ERROR",
      status: "failed",
      detail: errMsg,
      inspect: {
        ...(runResult.address ? { address: runResult.address } : {}),
        error: {
          code: runResult.error?.code,
          message: errMsg,
        },
      },
    });
  } else {
    cb.onNodePatch(genNodeId, { status: "failed" });
    cb.onStepUpsert({
      id: `step-${genNodeId}`,
      nodeId: genNodeId,
      title: "调用失败",
      tag: "ERROR",
      status: "failed",
      detail: errMsg,
      inspect: {
        ...(runResult.address ? { address: runResult.address } : {}),
        ...(runResult.taskId ? { taskId: runResult.taskId } : {}),
        ...(runResult.input ? { compiledInput: sanitizeDisplayRecord(runResult.input) } : {}),
        error: {
          code: runResult.error?.code,
          httpStatus:
            runResult.error && "httpStatus" in runResult.error
              ? runResult.error.httpStatus
              : undefined,
          message: errMsg,
          hint: runResult.error && "hint" in runResult.error ? runResult.error.hint : undefined,
        },
      },
    });
  }
  cb.onStatus("failed", errMsg);
}

async function runWorkflowSpecWithCallbacks(
  runtime: CachedRuntime,
  spec: WorkflowSpec,
  wfName: string,
  nodeMap: Map<string, DagDisplayNode>,
  cb: RealExecutionCallbacks,
  signal: AbortSignal,
  opts: {
    slots?: Record<string, SlotInputValue | undefined>;
    resumeFrom?: string;
    acknowledgeUnknownNodeIds?: string[];
  },
): Promise<void> {
  let artCounter = 0;
  let firstFailedNodeTitle: string | null = null;
  let sawRunDone = false;
  const pinnedAddressByNode = new Map<string, string>();
  for (const specNode of spec.nodes) {
    if (specNode.type === "generate" && specNode.pinned?.address) {
      pinnedAddressByNode.set(specNode.id, specNode.pinned.address);
    }
  }

  cb.onWorkflowContext?.({
    spec: structuredClone(spec),
    ...(opts.slots ? { slots: structuredClone(opts.slots) } : {}),
  });

  const handleEvent = (ev: WorkflowEvent) => {
    if (ev.type === "node_failed") {
      studioLog.error(
        "workflow",
        `节点失败 [${ev.nodeId}]: ${ev.state.error?.message ?? "未知错误"}`,
        {
          meta: { nodeId: ev.nodeId, error: ev.state.error },
        },
      );
    } else if (ev.type === "node_unknown") {
      studioLog.warn("workflow", `节点触发防双扣熔断 [${ev.nodeId}]`, {
        meta: { nodeId: ev.nodeId, error: ev.state.error },
      });
    } else if (
      ev.type === "run_start" ||
      ev.type === "run_done" ||
      ev.type === "node_start" ||
      ev.type === "node_done"
    ) {
      studioLog.info(
        "workflow",
        `${ev.type}${"nodeId" in ev && ev.nodeId ? ` [${ev.nodeId}]` : ""}`,
        {
          meta: {
            workflow: wfName,
            ...(ev.type === "run_done" ? { status: ev.snapshot.status } : {}),
          },
        },
      );
    }
    switch (ev.type) {
      case "run_start":
        cb.onRunId?.(ev.runId);
        cb.onStatus("running", `正在执行「${wfName}」…`);
        break;
      case "node_start": {
        if (ev.nodeId === "start" || ev.nodeId === "end") return;
        const n = nodeMap.get(ev.nodeId);
        const pinnedAddr = pinnedAddressByNode.get(ev.nodeId);
        cb.onNodePatch(ev.nodeId, {
          status: "running",
          ...(pinnedAddr ? { pinned: true, pinnedAddress: pinnedAddr, pinnable: true } : {}),
        });
        cb.onStatus(
          "running",
          pinnedAddr
            ? `0-LLM 固化执行 · ${n?.title ?? ev.title ?? ev.nodeId}`
            : `执行节点 · ${n?.title ?? ev.title ?? ev.nodeId}`,
        );
        cb.onStepUpsert({
          id: `step-${ev.nodeId}`,
          nodeId: ev.nodeId,
          title: n?.title ?? ev.title ?? ev.nodeId,
          tag:
            ev.nodeType === "llm"
              ? runtime.llmModel
              : (pinnedAddr ?? n?.capabilityId ?? ev.nodeType),
          status: "running",
          pinned: Boolean(pinnedAddr),
          detail:
            ev.nodeType === "llm"
              ? "正在调用自定义 LLM 推理…"
              : pinnedAddr
                ? "已固化 · 跳过 LLM 路由与编译，0-LLM 直连 replay…"
                : "正在路由并提交至 Mivo…",
        });
        break;
      }
      case "node_cached": {
        if (ev.nodeId === "start" || ev.nodeId === "end") return;
        const n = nodeMap.get(ev.nodeId);
        cb.onNodePatch(ev.nodeId, { status: "cached", elapsedMs: 0 });
        cb.onStepUpsert({
          id: `step-${ev.nodeId}`,
          nodeId: ev.nodeId,
          title: `${n?.title ?? ev.nodeId} (命中缓存)`,
          tag: "CACHED",
          status: "cached",
          latencyMs: 0,
        });
        break;
      }
      case "router_event": {
        const patch = routerEventToStepPatch(ev.event);
        if (!patch) return;
        const n = nodeMap.get(ev.nodeId);
        cb.onStepUpsert({
          id: `step-${ev.nodeId}`,
          nodeId: ev.nodeId,
          title: n?.title ?? ev.nodeId,
          tag: patch.inspect?.address ?? n?.capabilityId ?? "MIVO",
          status: "running",
          detail: patch.msg,
          events: [patch.event],
          ...(patch.inspect ? { inspect: patch.inspect } : {}),
        });
        break;
      }
      case "node_done": {
        if (ev.nodeId === "start" || ev.nodeId === "end") return;
        const n = nodeMap.get(ev.nodeId);
        const ms = ev.state.durationMs ? Math.round(ev.state.durationMs) : undefined;
        const pinnedAddr = pinnedAddressByNode.get(ev.nodeId);
        const hasCompiled = Boolean(
          ev.state.type === "generate" && ev.state.address && ev.state.compiledInput,
        );
        cb.onNodePatch(ev.nodeId, {
          status: ev.state.cached ? "cached" : "succeeded",
          elapsedMs: ms,
          ...(ev.state.address ? { capabilityId: ev.state.address.split("#")[0] } : {}),
          ...(ev.state.type === "generate"
            ? {
                pinnable: hasCompiled || Boolean(pinnedAddr),
                pinned: Boolean(pinnedAddr),
                ...(pinnedAddr ? { pinnedAddress: pinnedAddr } : {}),
              }
            : {}),
        });

        if (ev.state.type === "llm" && ev.state.output) {
          cb.onTextOutput(
            ev.nodeId,
            formatLlmTextOutput(n?.title ?? ev.nodeId, runtime.llmModel, ev.state.output),
          );
          const llmSummary = ev.state.output.fields
            ? `已输出 ${Object.keys(ev.state.output.fields).length} 个结构化字段`
            : "文本推理完成";
          cb.onStepUpsert({
            id: `step-${ev.nodeId}`,
            nodeId: ev.nodeId,
            title: n?.title ?? ev.nodeId,
            tag: runtime.llmModel,
            status: ev.state.cached ? "cached" : "succeeded",
            latencyMs: ms,
            detail: llmSummary,
            events: [{ ts: clockNow(), stage: "llm", message: llmSummary, durationMs: ms }],
            inspect: {
              llmOutput: ev.state.output.fields
                ? sanitizeDisplayRecord(ev.state.output.fields)
                : ev.state.output.text,
            },
          });
        } else if (ev.state.type === "generate" && ev.state.output) {
          const fallbackKind =
            n?.mediaKind === "video" || n?.mediaKind === "model3d" || n?.mediaKind === "audio"
              ? n.mediaKind
              : "image";
          const baseAssets = ev.state.output.assets ?? [];
          const extraAssets = ev.state.output.raw
            ? extractMivoExtraArtifacts(ev.state.output.raw, fallbackKind)
            : [];
          const seen = new Set(baseAssets.map((a) => a.url));
          const mergedAssets = [...baseAssets, ...extraAssets.filter((a) => !seen.has(a.url))];

          const doneDetail = pinnedAddr
            ? `0-LLM 固化直连 · 已产出 ${mergedAssets.length} 项真实结果`
            : `已产出 ${mergedAssets.length} 项真实结果`;
          cb.onStepUpsert({
            id: `step-${ev.nodeId}`,
            nodeId: ev.nodeId,
            title: n?.title ?? ev.nodeId,
            tag: pinnedAddr ?? ev.state.address ?? n?.capabilityId ?? "MIVO",
            status: ev.state.cached ? "cached" : "succeeded",
            latencyMs: ms,
            pinned: Boolean(pinnedAddr),
            detail: doneDetail,
            events: [{ ts: clockNow(), stage: "output", message: doneDetail, durationMs: ms }],
            inspect: {
              address: pinnedAddr ?? ev.state.address ?? n?.capabilityId,
              ...(ev.state.compiledInput
                ? { compiledInput: sanitizeDisplayRecord(ev.state.compiledInput) }
                : {}),
              artifactCount: mergedAssets.length,
            },
          });

          for (const art of toStudioArtifacts(
            ev.nodeId,
            n?.title ?? ev.nodeId,
            ev.state.address ?? n?.capabilityId ?? "Mivo",
            mergedAssets,
            artCounter,
          )) {
            artCounter += 1;
            cb.onArtifact(art);
          }
        }
        break;
      }
      case "node_failed": {
        const n = nodeMap.get(ev.nodeId);
        const nodeTitle = n?.title ?? ev.nodeId;
        const rawErr = ev.state.error?.message ?? "节点执行失败";
        const isCascadeAbort =
          firstFailedNodeTitle !== null &&
          (rawErr === "任务执行失败" || /aborted|已取消/i.test(rawErr));
        if (!firstFailedNodeTitle) {
          firstFailedNodeTitle = nodeTitle;
        }
        const displayDetail = isCascadeAbort
          ? `因并行节点「${firstFailedNodeTitle}」失败而被连带中止`
          : rawErr;
        cb.onNodePatch(ev.nodeId, { status: "failed" });
        cb.onStepUpsert({
          id: `step-${ev.nodeId}`,
          nodeId: ev.nodeId,
          title: nodeTitle,
          tag: isCascadeAbort ? "CANCELLED" : "FAILED",
          status: "failed",
          detail: displayDetail,
          events: [{ ts: clockNow(), stage: "error", message: displayDetail }],
          inspect: {
            ...(ev.state.address ? { address: ev.state.address } : {}),
            ...(ev.state.compiledInput
              ? { compiledInput: sanitizeDisplayRecord(ev.state.compiledInput) }
              : {}),
            error: {
              code: ev.state.error?.code,
              message: displayDetail,
            },
          },
        });
        break;
      }
      case "node_unknown": {
        const n = nodeMap.get(ev.nodeId);
        const unknownMsg =
          ev.state.error?.message ?? "已阻断自动重发，请核实 Mivo 记录后再人工放行 #resume";
        cb.onNodePatch(ev.nodeId, { status: "unknown" });
        cb.onStepUpsert({
          id: `step-${ev.nodeId}`,
          nodeId: ev.nodeId,
          title: `${n?.title ?? ev.nodeId} 上游状态不明`,
          tag: "UNKNOWN GUARD",
          status: "unknown",
          detail: unknownMsg,
          events: [{ ts: clockNow(), stage: "error", message: unknownMsg }],
          inspect: {
            ...(ev.state.address ? { address: ev.state.address } : {}),
            ...(ev.state.compiledInput
              ? { compiledInput: sanitizeDisplayRecord(ev.state.compiledInput) }
              : {}),
            error: {
              code: ev.state.error?.code ?? "OUTCOME_UNKNOWN",
              message: unknownMsg,
            },
          },
        });
        cb.onStatus("unknown", "结果不明 · 已熔断防双扣");
        break;
      }
      case "run_done": {
        sawRunDone = true;
        cb.onWorkflowContext?.({
          spec: structuredClone(spec),
          ...(opts.slots ? { slots: structuredClone(opts.slots) } : {}),
          snapshot: structuredClone(ev.snapshot),
        });
        if (ev.snapshot.status === "succeeded") {
          cb.onNodePatch("end", { status: "succeeded", elapsedMs: 5 });
          cb.onStatus("succeeded", `「${wfName}」全部执行完成`);
        } else if (ev.snapshot.status === "unknown") {
          cb.onStatus("unknown", "存在结果不明节点 · 已熔断防双扣");
        } else if (ev.snapshot.status === "failed") {
          cb.onStatus("failed", ev.snapshot.error?.message ?? "工作流执行失败");
        }
        break;
      }
      default:
        break;
    }
  };

  const submitted = await runtime.engine.submit(spec, {
    slots: opts.slots,
    resumeFrom: opts.resumeFrom,
    acknowledgeUnknownNodeIds: opts.acknowledgeUnknownNodeIds,
    onEvent: handleEvent,
  });

  cb.onRunId?.(submitted.runId);
  const view = await runtime.engine.waitTask(submitted.taskId, { signal });

  // 兜底：若外层 Executor 在 driver.submit() 校验阶段即拒单/失败（不会触发 run_done 事件），
  // 绝不能静默返回导致前端任务永远停留在 0% running 状态。
  if (!sawRunDone) {
    if (signal.aborted || view?.task.status === "cancelled") {
      return;
    }
    const taskStatus = view?.task.status;
    if (taskStatus === "succeeded") {
      cb.onNodePatch("end", { status: "succeeded", elapsedMs: 5 });
      cb.onStatus("succeeded", `「${wfName}」全部执行完成`);
      return;
    }
    const errMsg =
      view?.snapshot?.error?.message ??
      view?.task.error?.message ??
      `工作流启动校验未通过（状态：${taskStatus ?? "unknown"}）`;
    studioLog.error("workflow", `工作流未触发 run_done 即终止：${errMsg}`, {
      meta: {
        workflow: wfName,
        taskId: submitted.taskId,
        runId: submitted.runId,
        taskStatus,
        taskError: view?.task.error,
      },
    });
    cb.onStepUpsert({
      id: "step-wf-submit-error",
      nodeId: "start",
      title: "工作流启动校验未通过",
      tag: view?.task.error?.code ?? "ERROR",
      status: "failed",
      detail: errMsg,
      events: [{ ts: clockNow(), stage: "error", message: errMsg }],
      inspect: {
        error: {
          code: view?.task.error?.code,
          message: errMsg,
        },
      },
    });
    cb.onStatus("failed", errMsg);
  }
}

export async function executePlannedRealWorkflow(
  input: {
    draft: PlannedWorkflowDraft;
    mivo: MivoConnectionConfig;
    llm: LlmConnectionConfig;
    onMivoGrantRenewed?: (grant: MivoAuthGrant) => void;
  },
  cb: RealExecutionCallbacks,
  signal: AbortSignal,
): Promise<void> {
  const runtime = await getOrCreateRuntime(input.mivo, input.llm, input.onMivoGrantRenewed);
  const wfAssets =
    input.draft.assets.length > 0 ? await prepareWorkflowAssets(input.draft.assets, signal) : [];
  const normalized = normalizePlannedWorkflowSlots(
    input.draft.spec,
    input.draft.initialSlots,
    input.draft.originalPrompt,
    wfAssets,
  );
  const { spec, initialSlots } = normalized;
  const derived = deriveDagDisplay(spec);
  const nodes = derived.nodes.map((n) =>
    n.id === "start" ? { ...n, status: "succeeded" as const, elapsedMs: 6 } : n,
  );
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const wfName = spec.meta.name?.trim() || "动态规划工作流";

  if (normalized.repaired.length > 0) {
    studioLog.info(
      "workflow",
      `确认执行前已自动补全动态工作流槽位：${normalized.repaired.join(", ")}`,
      {
        meta: { workflow: wfName, repaired: normalized.repaired },
      },
    );
  }

  cb.onDagInit(wfName, nodes, derived.edges);
  cb.onStatus("running", `已确认 · 正在执行「${wfName}」…`);
  cb.onStepUpsert({
    id: "step-confirm",
    nodeId: "start",
    title: "用户已确认工作流方案",
    tag: "CONFIRMED",
    status: "succeeded",
    detail: `开始按 DAG 依赖调度 ${nodes.filter((n) => n.kind !== "start" && n.kind !== "end").length} 个节点`,
  });

  await runWorkflowSpecWithCallbacks(runtime, spec, wfName, nodeMap, cb, signal, {
    slots: initialSlots,
  });
}

export async function revisePlannedRealWorkflow(
  input: {
    draft: PlannedWorkflowDraft;
    instruction: string;
    mivo: MivoConnectionConfig;
    llm: LlmConnectionConfig;
    onMivoGrantRenewed?: (grant: MivoAuthGrant) => void;
  },
  cb: RealExecutionCallbacks,
  signal: AbortSignal,
): Promise<PlannedWorkflowDraft> {
  const runtime = await getOrCreateRuntime(input.mivo, input.llm, input.onMivoGrantRenewed);
  const t0 = performance.now();
  cb.onStatus("planning", "正在按你的意见微调工作流 DAG…");

  const wfAssets = await prepareWorkflowAssets(input.draft.assets, signal);
  const revised = await runtime.engine.plan({
    intent: input.instruction.trim(),
    existingSpec: input.draft.spec,
    ...(wfAssets.length > 0 ? { assets: wfAssets } : {}),
    plannerHints: PLANNER_HINTS,
    signal,
  });

  if (revised.status !== "ready") {
    throw new Error(revised.message || "微调工作流失败，请换一种描述重试");
  }

  const elapsedMs = Math.round(performance.now() - t0);
  const normalized = normalizePlannedWorkflowSlots(
    revised.spec,
    { ...input.draft.initialSlots, ...revised.initialSlots },
    input.draft.originalPrompt,
    wfAssets,
  );
  const derived = deriveDagDisplay(normalized.spec);
  const nodes = derived.nodes.map((n) =>
    n.id === "start" ? { ...n, status: "succeeded" as const, elapsedMs: 6 } : n,
  );
  const wfName = normalized.spec.meta.name?.trim() || "动态规划工作流";
  const workCount = nodes.filter((n) => n.kind !== "start" && n.kind !== "end").length;

  const nextDraft: PlannedWorkflowDraft = {
    ...input.draft,
    spec: normalized.spec,
    summary: revised.summary || `已按「${input.instruction.trim()}」更新工作流`,
    initialSlots: normalized.initialSlots,
  };

  studioLog.info("workflow", `对话改流完成：${wfName}（${workCount} 步）`, {
    durationMs: elapsedMs,
    meta: { instruction: input.instruction.trim() },
  });

  cb.onDagInit(wfName, nodes, derived.edges);
  cb.onPlanReady?.(nextDraft);
  cb.onStepUpsert({
    id: `step-revise-${Date.now()}`,
    nodeId: "start",
    title: `已微调工作流（${workCount} 步）`,
    tag: "REVISED",
    status: "succeeded",
    latencyMs: elapsedMs,
    detail: nextDraft.summary,
  });
  cb.onStatus("awaiting_confirm", `流程已更新（${workCount} 步）· 请确认后执行`);
  return nextDraft;
}

export async function resumeRealWorkflowRun(
  input: {
    workflowId: string;
    runId: string;
    unknownNodeIds: string[];
    plannedSpec?: WorkflowSpec;
    mivo: MivoConnectionConfig;
    llm: LlmConnectionConfig;
    onMivoGrantRenewed?: (grant: MivoAuthGrant) => void;
  },
  cb: RealExecutionCallbacks,
  signal: AbortSignal,
): Promise<void> {
  const wf = WORKFLOW_PRESETS.find((w) => w.id === input.workflowId);
  const spec = input.plannedSpec ?? wf?.spec;
  if (!spec) throw new Error(`未找到可续跑的工作流：${input.workflowId}`);
  const runtime = await getOrCreateRuntime(input.mivo, input.llm, input.onMivoGrantRenewed);
  const derived = deriveDagDisplay(spec);
  const nodeMap = new Map(derived.nodes.map((n) => [n.id, n]));
  const wfName = spec.meta.name || wf?.name || input.workflowId;
  cb.onStatus("running", `人工放行 · 正在从断点续跑「${wfName}」…`);
  await runWorkflowSpecWithCallbacks(runtime, spec, wfName, nodeMap, cb, signal, {
    resumeFrom: input.runId,
    acknowledgeUnknownNodeIds: input.unknownNodeIds,
  });
}

export interface ToggleWorkflowPinResult {
  spec: WorkflowSpec;
  pinned: boolean;
  address?: string;
  warning?: string;
}

/**
 * 真实的节点 Pin / Unpin 操作：
 * - 已固化时调用 `unpinNode` 解除固化，切回动态 AI 路由；
 * - 未固化时优先调用 `templatizePinnedNode`（自动反代上游引用并剔除场景 fixed 字段），
 *   极端情况下回退 `pinNodeFromSnapshot`，并执行 `validatePinnedWorkflow` 零成本静态校验。
 */
export function applyToggleWorkflowNodePin(
  spec: WorkflowSpec,
  nodeId: string,
  snapshot?: WorkflowRunSnapshot,
): ToggleWorkflowPinResult {
  const targetNode = spec.nodes.find((n) => n.id === nodeId);
  if (!targetNode || targetNode.type !== "generate") {
    throw new Error(`节点「${nodeId}」不是生成节点，无法固化`);
  }

  if (targetNode.pinned) {
    const nextSpec = unpinNode(spec, nodeId);
    studioLog.info("workflow", `已解除节点固化 [${nodeId}]，恢复动态路由`);
    return { spec: nextSpec, pinned: false };
  }

  const snapNode = snapshot?.nodes[nodeId];
  if (
    !snapNode ||
    snapNode.status !== "succeeded" ||
    !snapNode.address ||
    !snapNode.compiledInput
  ) {
    throw new Error(`节点「${targetNode.title}」尚无成功编译快照，运行完成后即可一键固化`);
  }

  let nextSpec: WorkflowSpec;
  let warning: string | undefined;
  try {
    nextSpec = templatizePinnedNode(spec, {
      nodeId,
      snapshot,
      capabilities: MIVO_CAPABILITIES,
      autoBindRefs: true,
    });
  } catch (err) {
    warning = err instanceof Error ? err.message : String(err);
    nextSpec = pinNodeFromSnapshot(spec, snapshot, nodeId);
  }

  const validation = validatePinnedWorkflow(nextSpec, MIVO_CAPABILITIES);
  if (!validation.valid) {
    const issueSummary = validation.issues.map((i) => i.message).join("；");
    warning = warning ? `${warning}；${issueSummary}` : issueSummary;
    studioLog.warn("workflow", `节点固化 [${nodeId}] 存在静态校验提示：${issueSummary}`, {
      meta: { nodeId, issues: validation.issues },
    });
  } else {
    studioLog.info("workflow", `节点已固化为 0-LLM [${nodeId}] → ${snapNode.address}`, {
      meta: { nodeId, address: snapNode.address, checkedNodes: validation.checkedNodes },
    });
  }

  const updatedNode = nextSpec.nodes.find((n) => n.id === nodeId);
  const pinnedAddress =
    updatedNode?.type === "generate" ? updatedNode.pinned?.address : snapNode.address;

  return {
    spec: nextSpec,
    pinned: true,
    address: pinnedAddress,
    ...(warning ? { warning } : {}),
  };
}

export function applyPinAllWorkflowNodes(
  spec: WorkflowSpec,
  snapshot?: WorkflowRunSnapshot,
): { spec: WorkflowSpec; pinnedIds: string[]; skippedIds: string[] } {
  let current = spec;
  const pinnedIds: string[] = [];
  const skippedIds: string[] = [];

  for (const node of spec.nodes) {
    if (node.type !== "generate") continue;
    if (node.pinned) {
      pinnedIds.push(node.id);
      continue;
    }
    const snapNode = snapshot?.nodes[node.id];
    if (
      !snapNode ||
      snapNode.status !== "succeeded" ||
      !snapNode.address ||
      !snapNode.compiledInput
    ) {
      skippedIds.push(node.id);
      continue;
    }
    try {
      const res = applyToggleWorkflowNodePin(current, node.id, snapshot);
      current = res.spec;
      if (res.pinned) pinnedIds.push(node.id);
    } catch {
      skippedIds.push(node.id);
    }
  }

  return { spec: current, pinnedIds, skippedIds };
}

/**
 * 真实工作流固化重跑：所有带 `node.pinned` 的 generate 节点均由 `@miragari/aigc-workflow`
 * 自动本地替换 `{{...}}` 引用并直连 `router.replay()`，零 LLM 路由与编译开销。
 */
export async function rerunRealWorkflowWithPins(
  input: {
    spec: WorkflowSpec;
    wfName: string;
    slots?: Record<string, SlotInputValue | undefined>;
    mivo: MivoConnectionConfig;
    llm: LlmConnectionConfig;
    onMivoGrantRenewed?: (grant: MivoAuthGrant) => void;
  },
  cb: RealExecutionCallbacks,
  signal: AbortSignal,
): Promise<void> {
  const runtime = await getOrCreateRuntime(input.mivo, input.llm, input.onMivoGrantRenewed);
  const derived = deriveDagDisplay(input.spec);
  const nodes = derived.nodes.map((n) =>
    n.id === "start" ? { ...n, status: "succeeded" as const, elapsedMs: 4 } : n,
  );
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const genNodes = input.spec.nodes.filter((n) => n.type === "generate");
  const pinnedCount = genNodes.filter((n) => Boolean(n.pinned)).length;

  cb.onDagInit(input.wfName, nodes, derived.edges);
  cb.onStatus(
    "running",
    pinnedCount === genNodes.length && genNodes.length > 0
      ? `0-LLM 固化重跑 · 正在执行「${input.wfName}」…`
      : `固化重跑（${pinnedCount}/${genNodes.length} 节点 0-LLM）· 「${input.wfName}」…`,
  );
  cb.onStepUpsert({
    id: "step-pin-rerun",
    nodeId: "start",
    title: `固化重跑启动（${pinnedCount}/${genNodes.length} 生成节点 0-LLM）`,
    tag: "0-LLM PIN",
    status: "succeeded",
    pinned: pinnedCount > 0,
    detail:
      pinnedCount > 0
        ? "已固化节点将跳过 LLM 意图路由与参数编译，直接调用 router.replay()"
        : "当前无固化节点，将按动态路由重新执行",
  });

  studioLog.info(
    "workflow",
    `发起固化重跑：${input.wfName}（${pinnedCount}/${genNodes.length} 节点已固化）`,
    {
      meta: { workflowId: input.spec.meta.id, pinnedCount, totalGenerateNodes: genNodes.length },
    },
  );

  await runWorkflowSpecWithCallbacks(runtime, input.spec, input.wfName, nodeMap, cb, signal, {
    slots: input.slots,
  });
}

/**
 * 单步任务 0-LLM 固化重跑：跳过 LLM 意图路由与参数编译，直接调用 `router.replay(address, input)`。
 */
export async function rerunRealSingleStepReplay(
  input: {
    pin: SingleStepPinState;
    title: string;
    mivo: MivoConnectionConfig;
    llm: LlmConnectionConfig;
    onMivoGrantRenewed?: (grant: MivoAuthGrant) => void;
  },
  cb: RealExecutionCallbacks,
  signal: AbortSignal,
): Promise<void> {
  const runtime = await getOrCreateRuntime(input.mivo, input.llm, input.onMivoGrantRenewed);
  const resolvedCapId = input.pin.address.split("#")[0];
  const capPreset = CAPABILITY_PRESETS.find((c) => c.id === resolvedCapId);
  const mediaKind = mediaKindForCapabilityId(resolvedCapId);
  const genNodeId = "gen_single";

  const dagNodes: DagDisplayNode[] = [
    { id: "start", kind: "start", title: "输入", col: 0, status: "succeeded", elapsedMs: 2 },
    {
      id: "route",
      kind: "llm",
      title: "已跳过 LLM（Pin 直连）",
      mediaKind: "llm",
      col: 1,
      status: "cached",
      elapsedMs: 0,
    },
    {
      id: genNodeId,
      kind: "generate",
      title: capPreset?.name ?? resolvedCapId ?? input.title,
      capabilityId: resolvedCapId,
      mediaKind,
      pinned: true,
      pinnedAddress: input.pin.address,
      pinnable: true,
      col: 2,
      status: "running",
    },
    { id: "end", kind: "end", title: "产物", col: 3, status: "queued" },
  ];
  const dagEdges: DagDisplayEdge[] = [
    { id: "s1", from: "start", to: "route" },
    { id: "s2", from: "route", to: genNodeId },
    { id: "s3", from: genNodeId, to: "end" },
  ];

  cb.onDagInit(`${capPreset?.name ?? input.title} · 0-LLM 重跑`, dagNodes, dagEdges);
  cb.onSingleStepCompiled?.({ ...input.pin, pinned: true });
  cb.onStatus("running", `0-LLM 直连 replay · ${input.pin.address}…`);
  cb.onStepUpsert({
    id: "step-route",
    nodeId: "route",
    title: `跳过 LLM 路由与编译 · 复用 ${input.pin.address}`,
    tag: "0-LLM PIN",
    status: "cached",
    latencyMs: 0,
    pinned: true,
    detail: `直接回放已固化参数：\n${JSON.stringify(input.pin.input, null, 2).slice(0, 240)}`,
  });
  cb.onTextOutput("route", {
    title: `0-LLM 固化参数 (${input.pin.address})`,
    model: "router.replay (0 LLM)",
    content: JSON.stringify(input.pin.input, null, 2),
    createdAt: clockNow(),
  });
  cb.onStepUpsert({
    id: `step-${genNodeId}`,
    nodeId: genNodeId,
    title: capPreset?.name ?? input.title,
    tag: input.pin.address,
    status: "running",
    pinned: true,
    detail: "0-LLM 直连 Mivo 执行中…",
  });

  studioLog.info("router", `发起单步 0-LLM replay：${input.pin.address}`, {
    meta: { address: input.pin.address },
  });

  let artCounter = 0;
  const runResult = await runtime.router.replay(
    input.pin.address,
    structuredClone(input.pin.input),
    {
      signal,
      onEvent: (ev) => {
        const msg = summarizeRouterEvent(ev);
        if (msg) {
          studioLog.info("router", msg, { meta: { eventType: ev.type, replay: true } });
        }
        if (
          ev.type === "execute_start" ||
          ev.type === "execute_submitted" ||
          ev.type === "execute_progress"
        ) {
          cb.onStatus("running", msg ?? `0-LLM 直连执行 ${input.pin.address}…`);
          cb.onStepUpsert({
            id: `step-${genNodeId}`,
            nodeId: genNodeId,
            title: capPreset?.name ?? input.title,
            tag: input.pin.address,
            status: "running",
            pinned: true,
            detail: msg ?? undefined,
          });
        }
      },
    },
  );

  if (runResult.status === "succeeded") {
    const fallbackKind =
      mediaKind === "video" || mediaKind === "model3d" || mediaKind === "audio"
        ? mediaKind
        : "image";
    const assets = extractMivoExtraArtifacts(runResult.task?.result, fallbackKind);
    const totalMs = Math.round(runResult.trace.totalDurationMs);

    cb.onNodePatch(genNodeId, {
      status: "succeeded",
      elapsedMs: totalMs,
      pinned: true,
      pinnedAddress: input.pin.address,
      pinnable: true,
    });
    cb.onStepUpsert({
      id: `step-${genNodeId}`,
      nodeId: genNodeId,
      title: capPreset?.name ?? input.title,
      tag: input.pin.address,
      status: "succeeded",
      latencyMs: totalMs,
      pinned: true,
      detail: `0-LLM 固化重跑成功 · 产出 ${assets.length} 项真实结果`,
    });

    for (const art of toStudioArtifacts(
      genNodeId,
      capPreset?.name ?? input.title,
      input.pin.address,
      assets,
      artCounter,
    )) {
      artCounter += 1;
      cb.onArtifact(art);
    }

    cb.onNodePatch("end", { status: "succeeded", elapsedMs: 3 });
    cb.onStatus("succeeded", "0-LLM 固化重跑完成");
    return;
  }

  if (runResult.status === "unknown") {
    cb.onNodePatch(genNodeId, { status: "unknown" });
    cb.onStepUpsert({
      id: `step-${genNodeId}`,
      nodeId: genNodeId,
      title: "上游状态不明 · 已熔断防双扣",
      tag: "UNKNOWN GUARD",
      status: "unknown",
      pinned: true,
      detail: runResult.error?.message ?? "请先核对 Mivo 平台记录后再人工放行",
    });
    cb.onStatus("unknown", "结果不明 · 已熔断防双扣");
    return;
  }

  const errMsg = runResult.error?.message || "0-LLM 固化重跑失败";
  cb.onNodePatch(genNodeId, { status: "failed" });
  cb.onStepUpsert({
    id: `step-${genNodeId}`,
    nodeId: genNodeId,
    title: "0-LLM 重跑失败",
    tag: "ERROR",
    status: "failed",
    pinned: true,
    detail: errMsg,
  });
  cb.onStatus("failed", errMsg);
}
