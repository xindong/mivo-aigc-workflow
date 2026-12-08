import { DEFAULT_MIVO_ORIGIN, normalizeOrigin } from "./mivo-auth";
import { studioFetch } from "./studio-logger";
import type { LlmConnectionConfig, MivoConnectionConfig, StudioSettings } from "./studio-types";

const STORAGE_KEY = "mivo-aigc-workflow.settings.v1";

export const DEFAULT_SETTINGS: StudioSettings = {
  demoMode: true,
  autoWorkflow: {
    enabled: true,
    executionMode: "confirm",
  },
  mivo: {
    origin: DEFAULT_MIVO_ORIGIN,
    baseUrl: "",
    apiKey: "",
    signOutputUrls: true,
  },
  llm: {
    baseUrl: "https://api.openai.com/v1",
    apiKey: "",
    modelId: "gpt-4.1-mini",
  },
};

export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

/**
 * 规范化 OpenAI-compatible LLM Base URL：
 * - 兼容用户直接粘贴完整 `/chat/completions` 地址（自动剥离尾部 `/chat/completions`）；
 * - 若只填了根域名（无路径），自动补 `/v1`，保证下游 OpenAiCompatibleLlm 拼出 `.../v1/chat/completions`。
 */
export function normalizeLlmBaseUrl(raw: string): string {
  const clean = normalizeBaseUrl(raw).replace(/\/chat\/completions$/i, "");
  if (!clean) return "";
  try {
    const parsed = new URL(clean);
    if (!parsed.pathname || parsed.pathname === "/") {
      return `${clean}/v1`;
    }
  } catch {
    // 非标准 URL 保持原样
  }
  return clean;
}

export function isMivoConfigured(cfg: MivoConnectionConfig): boolean {
  const now = Date.now();
  if (cfg.ticket) {
    const keyValid = Boolean(cfg.key?.apiKey && cfg.key.expiresAt > now);
    const canRefresh = cfg.ticket.refreshExpiresAt > now;
    return keyValid || canRefresh;
  }
  return (
    cfg.apiKey.trim().length > 0 &&
    (normalizeBaseUrl(cfg.baseUrl).length > 0 || normalizeOrigin(cfg.origin).length > 0)
  );
}

export function isMivoAutoManaged(cfg: MivoConnectionConfig): boolean {
  return Boolean(cfg.ticket && cfg.key);
}

export function isLlmConfigured(cfg: LlmConnectionConfig): boolean {
  return (
    normalizeBaseUrl(cfg.baseUrl).length > 0 &&
    cfg.apiKey.trim().length > 0 &&
    cfg.modelId.trim().length > 0
  );
}

export function countConfiguredServices(settings: Pick<StudioSettings, "mivo" | "llm">): number {
  return (isMivoConfigured(settings.mivo) ? 1 : 0) + (isLlmConfigured(settings.llm) ? 1 : 0);
}

export function loadStudioSettings(): StudioSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<StudioSettings>;
    return {
      demoMode: typeof parsed.demoMode === "boolean" ? parsed.demoMode : DEFAULT_SETTINGS.demoMode,
      autoWorkflow: {
        enabled:
          typeof parsed.autoWorkflow?.enabled === "boolean"
            ? parsed.autoWorkflow.enabled
            : DEFAULT_SETTINGS.autoWorkflow.enabled,
        executionMode:
          parsed.autoWorkflow?.executionMode === "auto" ||
          parsed.autoWorkflow?.executionMode === "confirm"
            ? parsed.autoWorkflow.executionMode
            : DEFAULT_SETTINGS.autoWorkflow.executionMode,
      },
      mivo: {
        origin:
          typeof parsed.mivo?.origin === "string" && parsed.mivo.origin.trim()
            ? normalizeOrigin(parsed.mivo.origin)
            : DEFAULT_MIVO_ORIGIN,
        baseUrl:
          typeof parsed.mivo?.baseUrl === "string"
            ? parsed.mivo.baseUrl
            : DEFAULT_SETTINGS.mivo.baseUrl,
        apiKey:
          typeof parsed.mivo?.apiKey === "string"
            ? parsed.mivo.apiKey
            : DEFAULT_SETTINGS.mivo.apiKey,
        ...(parsed.mivo?.ticket ? { ticket: parsed.mivo.ticket } : {}),
        ...(parsed.mivo?.key ? { key: parsed.mivo.key } : {}),
        signOutputUrls:
          typeof parsed.mivo?.signOutputUrls === "boolean"
            ? parsed.mivo.signOutputUrls
            : DEFAULT_SETTINGS.mivo.signOutputUrls,
      },
      llm: {
        baseUrl:
          typeof parsed.llm?.baseUrl === "string"
            ? parsed.llm.baseUrl
            : DEFAULT_SETTINGS.llm.baseUrl,
        apiKey:
          typeof parsed.llm?.apiKey === "string" ? parsed.llm.apiKey : DEFAULT_SETTINGS.llm.apiKey,
        modelId:
          typeof parsed.llm?.modelId === "string"
            ? parsed.llm.modelId
            : DEFAULT_SETTINGS.llm.modelId,
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveStudioSettings(settings: StudioSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
  latencyMs: number;
}

/** 轻量校验用户自定义 OpenAI-compatible LLM（URL + Key + Model ID） */
export async function testLlmConnection(cfg: LlmConnectionConfig): Promise<ConnectionTestResult> {
  const base = normalizeLlmBaseUrl(cfg.baseUrl);
  const apiKey = cfg.apiKey.trim();
  const model = cfg.modelId.trim();
  if (!base || !apiKey || !model) {
    return { ok: false, message: "请先完整填写 URL、API Key 与 Model ID", latencyMs: 0 };
  }
  const endpoint = `${base}/chat/completions`;
  const t0 = performance.now();
  try {
    const sendTest = (includeMaxTokens: boolean) =>
      studioFetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: "Reply with OK only." }],
          // 给推理型模型留足思考 token，避免 content 被截断为空
          ...(includeMaxTokens ? { max_tokens: 256000 } : {}),
          temperature: 0,
        }),
      });

    let resp = await sendTest(true);
    let text = await resp.text();
    // 若上游模型上限低于 256000 导致 400 校验拒绝 max_tokens，自动去掉 max_tokens 重试一次
    if (!resp.ok && resp.status === 400 && /max_tokens/i.test(text)) {
      resp = await sendTest(false);
      text = await resp.text();
    }
    const latencyMs = Math.round(performance.now() - t0);
    if (!resp.ok) {
      return {
        ok: false,
        message: `HTTP ${resp.status}: ${text.slice(0, 140) || resp.statusText}`,
        latencyMs,
      };
    }
    const json = JSON.parse(text) as {
      choices?: Array<{
        message?: {
          content?: string | Array<{ text?: string }> | null;
          reasoning_content?: string | null;
        };
      }>;
    };
    const msg = json.choices?.[0]?.message;
    const rawContent = msg?.content;
    const reply = (
      typeof rawContent === "string"
        ? rawContent
        : Array.isArray(rawContent)
          ? rawContent.map((p) => p?.text ?? "").join("")
          : ""
    ).trim();
    const reasoning =
      typeof msg?.reasoning_content === "string" ? msg.reasoning_content.trim() : "";
    if (!reply && !reasoning) {
      return { ok: false, message: "接口已通但未返回标准 choices[0].message.content", latencyMs };
    }
    return { ok: true, message: `模型响应正常 (${model}) · ${latencyMs}ms`, latencyMs };
  } catch (err) {
    return {
      ok: false,
      message: `网络或 CORS 失败：${err instanceof Error ? err.message : String(err)}`,
      latencyMs: Math.round(performance.now() - t0),
    };
  }
}
