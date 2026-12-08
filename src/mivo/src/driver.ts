/**
 * Mivo 专属执行驱动（driver: "x-mivo"）。
 *
 * 零 node:* 依赖，仅使用标准 fetch，可在 Node、浏览器与插件沙箱中使用。
 *
 * 统一封装 Mivo 平台通用协议：
 *   1. 鉴权：POST {baseUrl}/state/token { apiKey } → JWT session（按 baseUrl+apiKey 缓存，临期/401 自动续期）
 *   2. 会话：
 *      - createOrReuse：按 sessionType 调 POST {baseUrl}/message/chat { type } 创建并缓存复用 chatSessionId
 *      - inheritFromMessage：调 GET {baseUrl}/message/{parentMessageId} 读取父消息 chatSessionId
 *   3. 提交：
 *      - message.create    → POST {baseUrl}/message
 *      - message.submit    → POST {baseUrl}/message/submit
 *      - file.export-model → POST {baseUrl}/file/export-model
 *   4. 轮询：
 *      - message.create / message.submit → GET {baseUrl}/message/{remoteId}
 *        （处理刚入库未初始化 content 时可能返回 404「消息内容不存在」的瞬态）
 *      - file.export-model               → GET {baseUrl}/file/export-model/tasks/{remoteId}
 */
import {
  classifyPollStatus,
  classifySubmitStatus,
  renderTemplate,
  taskError,
  type Driver,
  type DriverContext,
  type DriverReply,
  type DriverTemplate,
  type PollResult,
  type PollTiming,
  type SubmitResult,
} from "@miragari/async-exec/core";

export const MIVO_DRIVER_NAME = "x-mivo" as const;

export type MivoOperation = "message.create" | "message.submit" | "file.export-model";

export interface MivoChatSessionSpec {
  strategy: "createOrReuse" | "inheritFromMessage";
  /** createOrReuse 时的会话类型（如 freeform / video / audio / model3d / tool / digital_character / motion） */
  type?: string;
  /** 注入 chatSessionId 的 JSON Pointer（默认 "/chatSessionId"） */
  target?: string;
  /** inheritFromMessage 时读取父消息 ID 的 JSON Pointer（默认 "/payload/messageId"） */
  messageIdPointer?: string;
}

export interface MivoExecutionDef {
  [key: string]: unknown;
  driver: typeof MIVO_DRIVER_NAME;
  operation: MivoOperation;
  /** Mivo API Base URL 模板（通常为 "{{config.BASE_URL}}"，包含 /api/v1，不含尾部斜杠） */
  baseUrl: string;
  /** Mivo API Key 模板（通常为 "{{secret.MIVO_API_KEY}}"） */
  apiKey: string;
  /** 可选：消息类操作的会话注入策略 */
  chatSession?: MivoChatSessionSpec;
  /** 提交请求体模板（支持 {{input.*}} / {{input.*?}}） */
  body: Record<string, unknown>;
  /** 轮询节奏配置 */
  poll?: Partial<PollTiming>;
}

export interface MivoDriverOptions {
  /** 自定义 fetch 实现（测试或代理环境使用） */
  fetch?: typeof fetch;
  /** Token 提前刷新缓冲时间（毫秒，默认 60_000） */
  tokenRefreshBufferMs?: number;
  /** 上游未返回 expiresAt 时的默认缓存时长（毫秒，默认 25 分钟） */
  defaultTokenTtlMs?: number;
  /**
   * 同一账号（baseUrl + apiKey）两次任务提交（POST /message、/message/submit、/file/export-model）
   * 之间的最小间隔（毫秒，默认 3100，覆盖 Mivo 上游 3 秒频控；设为 0 可关闭）。
   * 仅作用于提交阶段，不影响并发轮询与产物签名。
   */
  minSubmitIntervalMs?: number;
}

interface CachedToken {
  token: string;
  expiresAtMs: number;
}

interface SubmitPaceBucket {
  nextSlotAt: number;
  cooldownUntil: number;
}

const VALID_OPERATIONS = new Set<string>(["message.create", "message.submit", "file.export-model"]);
const KNOWN_EXEC_KEYS = new Set<string>(["driver", "operation", "baseUrl", "apiKey", "chatSession", "body", "poll"]);
const DEFAULT_TOKEN_REFRESH_BUFFER_MS = 60_000;
const DEFAULT_TOKEN_TTL_MS = 25 * 60_000;
export const DEFAULT_MIVO_MIN_SUBMIT_INTERVAL_MS = 3100;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function normalizeBaseUrl(url: string): string {
  return url.replace(/\/+$/, "");
}

function parseJsonSafe(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function decodePointer(pointer: string): string[] {
  const clean = pointer.startsWith("/") ? pointer.slice(1) : pointer;
  if (!clean) return [];
  return clean.split("/").map((seg) => seg.replace(/~1/g, "/").replace(/~0/g, "~"));
}

function getByPointer(obj: unknown, pointer: string): unknown {
  let cur: unknown = obj;
  for (const seg of decodePointer(pointer)) {
    if (!isPlainObject(cur)) return undefined;
    cur = cur[seg];
  }
  return cur;
}

function setByPointer(obj: Record<string, unknown>, pointer: string, value: unknown): void {
  const segs = decodePointer(pointer);
  if (segs.length === 0) return;
  let cur: Record<string, unknown> = obj;
  for (let i = 0; i < segs.length - 1; i++) {
    const key = segs[i]!;
    const next = cur[key];
    if (!isPlainObject(next)) {
      const created: Record<string, unknown> = {};
      cur[key] = created;
      cur = created;
    } else {
      cur = next;
    }
  }
  cur[segs[segs.length - 1]!] = value;
}

function parseRetryAfter(headers: Headers, nowMs: number): number | undefined {
  const raw = headers.get("retry-after");
  if (!raw) return undefined;
  const secs = Number(raw);
  if (Number.isFinite(secs) && secs >= 0) return secs * 1000;
  const dateMs = Date.parse(raw);
  if (Number.isFinite(dateMs)) return Math.max(0, dateMs - nowMs);
  return undefined;
}

/**
 * 解析 Mivo 429 冷却时间：
 * 1. 优先读取标准 Retry-After 响应头；
 * 2. 其次解析 Mivo 中文/英文提示文案（如 `{"detail":"请求过于频繁，请3秒后再试"}` → 3150ms）；
 * 3. 若状态码为 429 且均未提供，则回退到配置的最小提交间隔（或 3100ms）。
 */
function parseMivoRetryAfterMs(
  status: number,
  headers: Headers,
  text: string,
  nowMs: number,
  fallbackMs: number,
): number | undefined {
  const fromHeader = parseRetryAfter(headers, nowMs);
  if (fromHeader !== undefined) return fromHeader;
  if (status !== 429) return undefined;

  const zhMatch = text.match(/请\s*(\d+(?:\.\d+)?)\s*秒/i);
  if (zhMatch?.[1]) {
    const secs = Number(zhMatch[1]);
    if (Number.isFinite(secs) && secs > 0) return Math.ceil(secs * 1000) + 150;
  }
  const enMatch = text.match(/(?:try again|retry)\s+(?:in|after)\s*(\d+(?:\.\d+)?)\s*(?:s|sec|seconds?)/i);
  if (enMatch?.[1]) {
    const secs = Number(enMatch[1]);
    if (Number.isFinite(secs) && secs > 0) return Math.ceil(secs * 1000) + 150;
  }
  return fallbackMs > 0 ? fallbackMs : DEFAULT_MIVO_MIN_SUBMIT_INTERVAL_MS;
}

function sleepAbortable(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0 || signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function parseExpiresAtMs(raw: unknown, nowMs: number, defaultTtlMs: number): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw > 1e12 ? raw : raw * 1000;
  }
  if (typeof raw === "string" && raw) {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return nowMs + defaultTtlMs;
}

function classifyFetchErrorKind(err: unknown): "config" | "pre-send" | "unknown" {
  const e = err as { name?: string; message?: string; cause?: { code?: string } };
  const code = e?.cause?.code ?? "";
  const msg = String(e?.message ?? "");
  if (e?.name === "TypeError" && /invalid url|failed to parse url/i.test(msg)) return "config";
  if (["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH"].includes(code)) return "pre-send";
  return "unknown";
}

interface HttpCallResult {
  status: number;
  headers: Headers;
  text: string;
  json?: unknown;
}

async function httpJson(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  signal: AbortSignal,
): Promise<HttpCallResult> {
  const res = await fetchImpl(url, { ...init, signal });
  const text = await res.text();
  return { status: res.status, headers: res.headers, text, json: parseJsonSafe(text) };
}

function toReply(r: HttpCallResult): DriverReply {
  return { status: r.status, text: r.text, json: r.json };
}

/**
 * 创建 Mivo 执行驱动实例（driver: "x-mivo"）。
 * 每个驱动实例维护独立的内存 Token 缓存与 ChatSession 缓存。
 */
export function mivoDriver(opts: MivoDriverOptions = {}): Driver {
  const getFetch = (): typeof fetch => opts.fetch ?? globalThis.fetch;
  const refreshBufferMs = opts.tokenRefreshBufferMs ?? DEFAULT_TOKEN_REFRESH_BUFFER_MS;
  const defaultTokenTtlMs = opts.defaultTokenTtlMs ?? DEFAULT_TOKEN_TTL_MS;
  const minSubmitIntervalMs =
    opts.minSubmitIntervalMs !== undefined && Number.isFinite(opts.minSubmitIntervalMs) && opts.minSubmitIntervalMs >= 0
      ? opts.minSubmitIntervalMs
      : DEFAULT_MIVO_MIN_SUBMIT_INTERVAL_MS;

  const tokenCache = new Map<string, CachedToken>();
  const tokenInflight = new Map<string, Promise<string>>();
  const sessionCache = new Map<string, string>();
  const submitBuckets = new Map<string, SubmitPaceBucket>();

  async function waitSubmitPace(accountKey: string, ctx: DriverContext, signal: AbortSignal): Promise<"ok" | "aborted" | "timeout"> {
    if (minSubmitIntervalMs <= 0) {
      const existing = submitBuckets.get(accountKey);
      if (!existing || existing.cooldownUntil <= ctx.now()) return "ok";
    }
    let bucket = submitBuckets.get(accountKey);
    if (!bucket) {
      bucket = { nextSlotAt: 0, cooldownUntil: 0 };
      submitBuckets.set(accountKey, bucket);
    }
    while (!signal.aborted) {
      const now = ctx.now();
      const scheduledAt = Math.max(now, bucket.nextSlotAt, bucket.cooldownUntil);
      bucket.nextSlotAt = scheduledAt + minSubmitIntervalMs;
      const waitMs = scheduledAt - now;
      if (waitMs > 0) {
        await sleepAbortable(waitMs, signal);
        if (signal.aborted) {
          return ctx.signal.aborted ? "aborted" : "timeout";
        }
      }
      if (ctx.now() >= bucket.cooldownUntil) return "ok";
    }
    return ctx.signal.aborted ? "aborted" : "timeout";
  }

  function bumpSubmitCooldown(accountKey: string, retryAfterMs: number, nowMs: number): void {
    if (retryAfterMs <= 0) return;
    const until = nowMs + retryAfterMs;
    const bucket = submitBuckets.get(accountKey) ?? { nextSlotAt: 0, cooldownUntil: 0 };
    if (until > bucket.cooldownUntil) bucket.cooldownUntil = until;
    if (until > bucket.nextSlotAt) bucket.nextSlotAt = until;
    submitBuckets.set(accountKey, bucket);
  }

  async function resolveAuth(exec: MivoExecutionDef, ctx: DriverContext): Promise<{ baseUrl: string; apiKey: string }> {
    const baseUrlRaw = await renderTemplate(exec.baseUrl, ctx.template);
    const apiKeyRaw = await renderTemplate(exec.apiKey, ctx.template);
    if (typeof baseUrlRaw !== "string" || !/^https?:\/\//i.test(baseUrlRaw)) {
      throw new Error(`Invalid Mivo baseUrl: ${String(baseUrlRaw ?? "(empty)")}`);
    }
    if (typeof apiKeyRaw !== "string" || !apiKeyRaw.trim()) {
      throw new Error("Missing Mivo API key");
    }
    return { baseUrl: normalizeBaseUrl(baseUrlRaw), apiKey: apiKeyRaw.trim() };
  }

  async function getSessionToken(
    baseUrl: string,
    apiKey: string,
    ctx: DriverContext,
    signal: AbortSignal,
    forceRefresh = false,
  ): Promise<{ ok: true; token: string } | { ok: false; result: SubmitResult }> {
    const cacheKey = `${baseUrl}\0${apiKey}`;
    const nowMs = ctx.now();
    if (!forceRefresh) {
      const cached = tokenCache.get(cacheKey);
      if (cached && cached.expiresAtMs - refreshBufferMs > nowMs) {
        return { ok: true, token: cached.token };
      }
      const pending = tokenInflight.get(cacheKey);
      if (pending) {
        try {
          return { ok: true, token: await pending };
        } catch (err) {
          return {
            ok: false,
            result: { kind: "rejected", retry: false, error: taskError("AUTH", ctx.redact(String((err as Error)?.message ?? err)), false) },
          };
        }
      }
    } else {
      tokenCache.delete(cacheKey);
    }

    let resolveInflight!: (tok: string) => void;
    let rejectInflight!: (err: Error) => void;
    const inflightPromise = new Promise<string>((res, rej) => {
      resolveInflight = res;
      rejectInflight = rej;
    });
    tokenInflight.set(cacheKey, inflightPromise);

    try {
      const res = await httpJson(
        getFetch(),
        `${baseUrl}/state/token`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ apiKey }),
        },
        signal,
      );
      if (res.status < 200 || res.status >= 300) {
        const msg = `Mivo /state/token HTTP ${res.status}: ${ctx.redact(res.text).slice(0, 300)}`;
        const err = new Error(msg);
        rejectInflight(err);
        if (res.status === 429) {
          return {
            ok: false,
            result: {
              kind: "rejected",
              retry: true,
              retryAfterMs: parseRetryAfter(res.headers, ctx.now()),
              reply: toReply(res),
              error: taskError("RATE_LIMIT", msg, false, { httpStatus: res.status }),
            },
          };
        }
        if (res.status >= 500) {
          return {
            ok: false,
            result: {
              kind: "rejected",
              retry: true,
              reply: toReply(res),
              error: taskError("UPSTREAM_ERROR", msg, false, { httpStatus: res.status }),
            },
          };
        }
        return {
          ok: false,
          result: {
            kind: "rejected",
            retry: false,
            reply: toReply(res),
            error: taskError("AUTH", msg, false, { httpStatus: res.status }),
          },
        };
      }
      const json = isPlainObject(res.json) ? res.json : {};
      const token =
        (typeof json.session === "string" && json.session) ||
        (typeof json.access_token === "string" && json.access_token) ||
        (typeof json.token === "string" && json.token) ||
        "";
      if (!token) {
        const err = new Error("Mivo /state/token succeeded but response contains no session token");
        rejectInflight(err);
        return {
          ok: false,
          result: { kind: "fatal", error: taskError("RESULT_INVALID", err.message, false) },
        };
      }
      const expiresAtMs = parseExpiresAtMs(json.expiresAt, ctx.now(), defaultTokenTtlMs);
      tokenCache.set(cacheKey, { token, expiresAtMs });
      resolveInflight(token);
      return { ok: true, token };
    } catch (err) {
      rejectInflight(err instanceof Error ? err : new Error(String(err)));
      if (ctx.signal.aborted) return { ok: false, result: { kind: "aborted" } };
      const msg = ctx.redact(String((err as Error)?.message ?? err));
      const kind = classifyFetchErrorKind(err);
      if (kind === "config") {
        return { ok: false, result: { kind: "fatal", error: taskError("CONFIG", msg, false) } };
      }
      // 换 token 接口是只读鉴权步骤，不会扣费，网络失败可安全重试
      return { ok: false, result: { kind: "rejected", retry: true, error: taskError("NETWORK", `Mivo auth failed: ${msg}`, false) } };
    } finally {
      tokenInflight.delete(cacheKey);
    }
  }

  async function ensureChatSession(
    spec: MivoChatSessionSpec,
    body: Record<string, unknown>,
    baseUrl: string,
    apiKey: string,
    token: string,
    ctx: DriverContext,
    signal: AbortSignal,
  ): Promise<{ ok: true; token: string } | { ok: false; result: SubmitResult }> {
    const target = spec.target || "/chatSessionId";
    const existing = getByPointer(body, target);
    if (typeof existing === "string" && existing.trim()) {
      return { ok: true, token };
    }

    if (spec.strategy === "createOrReuse") {
      const sessionType = spec.type || "freeform";
      const cacheKey = `${baseUrl}\0${apiKey}\0${sessionType}`;
      const cachedId = sessionCache.get(cacheKey);
      if (cachedId) {
        setByPointer(body, target, cachedId);
        return { ok: true, token };
      }

      const callCreate = async (bearer: string) =>
        httpJson(
          getFetch(),
          `${baseUrl}/message/chat`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${bearer}`,
            },
            body: JSON.stringify({ type: sessionType }),
          },
          signal,
        );

      let activeToken = token;
      let res: HttpCallResult;
      try {
        res = await callCreate(activeToken);
        if (res.status === 401) {
          const refreshed = await getSessionToken(baseUrl, apiKey, ctx, signal, true);
          if (!refreshed.ok) return refreshed;
          activeToken = refreshed.token;
          res = await callCreate(activeToken);
        }
      } catch (err) {
        if (ctx.signal.aborted) return { ok: false, result: { kind: "aborted" } };
        return {
          ok: false,
          result: {
            kind: "rejected",
            retry: true,
            error: taskError("NETWORK", `Mivo /message/chat failed: ${ctx.redact(String((err as Error)?.message ?? err))}`, false),
          },
        };
      }

      if (res.status < 200 || res.status >= 300) {
        const msg = `Mivo /message/chat HTTP ${res.status}: ${ctx.redact(res.text).slice(0, 300)}`;
        const retry = res.status === 429 || res.status >= 500;
        const code = res.status === 429 ? "RATE_LIMIT" : res.status === 401 || res.status === 403 ? "AUTH" : res.status >= 500 ? "UPSTREAM_ERROR" : "UPSTREAM_REJECTED";
        return {
          ok: false,
          result: {
            kind: "rejected",
            retry,
            retryAfterMs: parseRetryAfter(res.headers, ctx.now()),
            reply: toReply(res),
            error: taskError(code, msg, false, { httpStatus: res.status }),
          },
        };
      }

      const json = isPlainObject(res.json) ? res.json : {};
      const chatId =
        (typeof json.id === "string" && json.id) ||
        (typeof json._id === "string" && json._id) ||
        (typeof json.chatSessionId === "string" && json.chatSessionId) ||
        "";
      if (!chatId) {
        return {
          ok: false,
          result: { kind: "fatal", error: taskError("RESULT_INVALID", "Mivo /message/chat response missing session id", false) },
        };
      }
      sessionCache.set(cacheKey, chatId);
      setByPointer(body, target, chatId);
      return { ok: true, token: activeToken };
    }

    // inheritFromMessage：从父消息读取 chatSessionId
    const parentPointer = spec.messageIdPointer || "/payload/messageId";
    const parentId = getByPointer(body, parentPointer);
    if (typeof parentId !== "string" || !parentId.trim()) {
      return {
        ok: false,
        result: { kind: "fatal", error: taskError("VALIDATION", `Missing parent message id at ${parentPointer}`, false) },
      };
    }

    const callGetParent = async (bearer: string) =>
      httpJson(
        getFetch(),
        `${baseUrl}/message/${encodeURIComponent(parentId.trim())}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${bearer}` },
        },
        signal,
      );

    let activeToken = token;
    let res: HttpCallResult;
    try {
      res = await callGetParent(activeToken);
      if (res.status === 401) {
        const refreshed = await getSessionToken(baseUrl, apiKey, ctx, signal, true);
        if (!refreshed.ok) return refreshed;
        activeToken = refreshed.token;
        res = await callGetParent(activeToken);
      }
    } catch (err) {
      if (ctx.signal.aborted) return { ok: false, result: { kind: "aborted" } };
      return {
        ok: false,
        result: {
          kind: "rejected",
          retry: true,
          error: taskError("NETWORK", `Mivo parent message lookup failed: ${ctx.redact(String((err as Error)?.message ?? err))}`, false),
        },
      };
    }

    if (res.status < 200 || res.status >= 300) {
      const msg = `Mivo GET /message/${parentId} HTTP ${res.status}: ${ctx.redact(res.text).slice(0, 300)}`;
      const retry = res.status === 429 || res.status >= 500;
      const code = res.status === 429 ? "RATE_LIMIT" : res.status === 401 || res.status === 403 ? "AUTH" : res.status >= 500 ? "UPSTREAM_ERROR" : "UPSTREAM_REJECTED";
      return {
        ok: false,
        result: {
          kind: "rejected",
          retry,
          retryAfterMs: parseRetryAfter(res.headers, ctx.now()),
          reply: toReply(res),
          error: taskError(code, msg, false, { httpStatus: res.status }),
        },
      };
    }

    const json = isPlainObject(res.json) ? res.json : {};
    const inheritedId = typeof json.chatSessionId === "string" ? json.chatSessionId : "";
    if (!inheritedId) {
      return {
        ok: false,
        result: { kind: "fatal", error: taskError("RESULT_INVALID", `Parent message ${parentId} has no chatSessionId`, false) },
      };
    }
    setByPointer(body, target, inheritedId);
    return { ok: true, token: activeToken };
  }

  return {
    name: MIVO_DRIVER_NAME,

    validate(exec, { label, mode }) {
      const p: string[] = [];
      for (const k of Object.keys(exec)) {
        if (!KNOWN_EXEC_KEYS.has(k)) {
          p.push(`${label}: unknown key "${k}" (x-mivo driver supports operation, baseUrl, apiKey, chatSession, body, poll)`);
        }
      }
      if (typeof exec.operation !== "string" || !VALID_OPERATIONS.has(exec.operation)) {
        p.push(`${label}.operation must be one of message.create / message.submit / file.export-model`);
      }
      if (typeof exec.baseUrl !== "string" || !exec.baseUrl) {
        p.push(`${label}.baseUrl must be a non-empty string`);
      } else if (!exec.baseUrl.startsWith("{{") && !/^https?:\/\//i.test(exec.baseUrl)) {
        p.push(`${label}.baseUrl must start with http:// or https:// (or be a {{…}} reference), got "${exec.baseUrl}"`);
      }
      if (typeof exec.apiKey !== "string" || !exec.apiKey) {
        p.push(`${label}.apiKey must be a non-empty string`);
      }
      if (!isPlainObject(exec.body)) {
        p.push(`${label}.body must be an object`);
      }
      if (exec.chatSession !== undefined) {
        if (!isPlainObject(exec.chatSession)) {
          p.push(`${label}.chatSession must be an object`);
        } else {
          const strat = exec.chatSession.strategy;
          if (strat !== "createOrReuse" && strat !== "inheritFromMessage") {
            p.push(`${label}.chatSession.strategy must be "createOrReuse" or "inheritFromMessage"`);
          }
          if (strat === "createOrReuse" && (typeof exec.chatSession.type !== "string" || !exec.chatSession.type)) {
            p.push(`${label}.chatSession.type is required when strategy is "createOrReuse"`);
          }
          if (strat === "inheritFromMessage" && exec.chatSession.messageIdPointer !== undefined && typeof exec.chatSession.messageIdPointer !== "string") {
            p.push(`${label}.chatSession.messageIdPointer must be a string`);
          }
        }
      }
      if (mode !== "poll") {
        p.push(`${label}: x-mivo driver requires completion.mode = "poll"`);
      }
      return p;
    },

    templates(exec, label): DriverTemplate[] {
      return [
        { where: `${label}.baseUrl`, value: exec.baseUrl, phase: "submit", url: true },
        { where: `${label}.apiKey`, value: exec.apiKey, phase: "submit" },
        { where: `${label}.body`, value: exec.body, phase: "submit" },
      ];
    },

    supportsCancel: () => false,

    pollTiming(exec) {
      const poll = isPlainObject(exec.poll) ? (exec.poll as Partial<PollTiming>) : {};
      return {
        intervalMs: poll.intervalMs ?? 2000,
        backoff: poll.backoff ?? 1.3,
        maxIntervalMs: poll.maxIntervalMs ?? 10_000,
      };
    },

    async submit(rawExec, ctx): Promise<SubmitResult> {
      const exec = rawExec as unknown as MivoExecutionDef;
      const signal = AbortSignal.any([ctx.signal, AbortSignal.timeout(ctx.timeoutMs)]);

      let baseUrl: string;
      let apiKey: string;
      try {
        ({ baseUrl, apiKey } = await resolveAuth(exec, ctx));
      } catch (err) {
        return { kind: "fatal", error: taskError("CONFIG", ctx.redact(String((err as Error)?.message ?? err)), false) };
      }

      const renderedBody = await renderTemplate(exec.body, ctx.template);
      if (!isPlainObject(renderedBody)) {
        return { kind: "fatal", error: taskError("CONFIG", "Rendered Mivo request body is not an object", false) };
      }

      // 1. 鉴权（换取或复用 JWT session）
      const auth = await getSessionToken(baseUrl, apiKey, ctx, signal);
      if (!auth.ok) return auth.result;
      let token = auth.token;

      // 2. 会话准备（仅 message.create / message.submit）
      if (exec.chatSession) {
        const sess = await ensureChatSession(exec.chatSession, renderedBody, baseUrl, apiKey, token, ctx, signal);
        if (!sess.ok) return sess.result;
        token = sess.token;
      }

      // 3. 按账号（baseUrl + apiKey）提交限流（默认 3.1s，避免并行节点同时打 POST /message 触发 429）
      const accountKey = `${baseUrl}\0${apiKey}`;
      const paceStatus = await waitSubmitPace(accountKey, ctx, signal);
      if (paceStatus === "aborted") return { kind: "aborted" };
      if (paceStatus === "timeout") {
        return {
          kind: "rejected",
          retry: false,
          error: taskError("TIMEOUT", "Timed out waiting for Mivo submit rate-limit slot", false),
        };
      }

      // 4. 确定提交端点
      const submitPath =
        exec.operation === "message.create"
          ? "/message"
          : exec.operation === "message.submit"
            ? "/message/submit"
            : "/file/export-model";
      const submitUrl = `${baseUrl}${submitPath}`;

      const sendSubmit = async (bearer: string) =>
        httpJson(
          getFetch(),
          submitUrl,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${bearer}`,
            },
            body: JSON.stringify(renderedBody),
          },
          signal,
        );

      let res: HttpCallResult;
      try {
        res = await sendSubmit(token);
        // 401 代表未通过认证（未接单），自动刷新一次 token 后重试
        if (res.status === 401) {
          const refreshed = await getSessionToken(baseUrl, apiKey, ctx, signal, true);
          if (!refreshed.ok) return refreshed.result;
          res = await sendSubmit(refreshed.token);
        }
      } catch (err) {
        if (ctx.signal.aborted) return { kind: "aborted" };
        const kind = classifyFetchErrorKind(err);
        const msg = ctx.redact(String((err as Error)?.message ?? err));
        if (kind === "config") return { kind: "fatal", error: taskError("CONFIG", msg, false) };
        if (kind === "pre-send") return { kind: "rejected", retry: true, error: taskError("NETWORK", `Could not reach Mivo: ${msg}`, false) };
        // 发送后断连/超时：可能已接单，严禁重发，标 unknown
        return {
          kind: "ambiguous",
          error: taskError("OUTCOME_UNKNOWN", `No definitive response from Mivo (${msg}); the request may have been accepted. Not resent.`, "unknown"),
        };
      }

      if (res.status >= 200 && res.status < 300) {
        return { kind: "accepted", reply: toReply(res) };
      }
      const retryAfterMs = parseMivoRetryAfterMs(res.status, res.headers, res.text, ctx.now(), minSubmitIntervalMs);
      if (res.status === 429 && retryAfterMs) {
        bumpSubmitCooldown(accountKey, retryAfterMs, ctx.now());
      }
      return classifySubmitStatus({ ...toReply(res), status: res.status }, ctx, retryAfterMs, "Mivo HTTP");
    },

    async poll(rawExec, ctx): Promise<PollResult> {
      const exec = rawExec as unknown as MivoExecutionDef;
      const signal = AbortSignal.any([ctx.signal, AbortSignal.timeout(ctx.timeoutMs)]);

      let baseUrl: string;
      let apiKey: string;
      try {
        ({ baseUrl, apiKey } = await resolveAuth(exec, ctx));
      } catch (err) {
        return { kind: "fatal", error: taskError("CONFIG", ctx.redact(String((err as Error)?.message ?? err)), false) };
      }

      const remoteIdRaw = ctx.template.vars.remoteId;
      if (typeof remoteIdRaw !== "string" || !remoteIdRaw) {
        return { kind: "fatal", error: taskError("CONFIG", "Missing remoteId for Mivo poll", false) };
      }

      const toPollFailure = (r: SubmitResult): PollResult => {
        if (r.kind === "aborted") return { kind: "aborted" };
        if (r.kind === "rejected") {
          return r.retry
            ? { kind: "transient", error: r.error, retryAfterMs: r.retryAfterMs, reply: r.reply }
            : { kind: "fatal", error: r.error, reply: r.reply };
        }
        if (r.kind === "fatal" || r.kind === "ambiguous") {
          return { kind: "fatal", error: r.error };
        }
        return { kind: "fatal", error: taskError("AUTH", "Unexpected Mivo auth state", false) };
      };

      const auth = await getSessionToken(baseUrl, apiKey, ctx, signal);
      if (!auth.ok) return toPollFailure(auth.result);

      const pollUrl =
        exec.operation === "file.export-model"
          ? `${baseUrl}/file/export-model/tasks/${encodeURIComponent(remoteIdRaw)}`
          : `${baseUrl}/message/${encodeURIComponent(remoteIdRaw)}`;

      const sendPoll = async (bearer: string) =>
        httpJson(
          getFetch(),
          pollUrl,
          {
            method: "GET",
            headers: { Authorization: `Bearer ${bearer}` },
          },
          signal,
        );

      let res: HttpCallResult;
      try {
        res = await sendPoll(auth.token);
        if (res.status === 401) {
          const refreshed = await getSessionToken(baseUrl, apiKey, ctx, signal, true);
          if (!refreshed.ok) return toPollFailure(refreshed.result);
          res = await sendPoll(refreshed.token);
        }
      } catch (err) {
        if (ctx.signal.aborted) return { kind: "aborted" };
        return {
          kind: "transient",
          error: taskError("NETWORK", `Mivo poll failed: ${ctx.redact(String((err as Error)?.message ?? err))}`, true),
        };
      }

      if (ctx.signal.aborted) return { kind: "aborted" };

      if (res.status >= 200 && res.status < 300) {
        return { kind: "reply", reply: toReply(res) };
      }

      // Mivo 特有瞬态：消息刚创建时 message.content 可能尚未初始化，GET /message/{id} 会返回 404「消息内容不存在」
      if (exec.operation !== "file.export-model" && res.status === 404 && res.text.includes("消息内容不存在")) {
        return {
          kind: "transient",
          reply: toReply(res),
          error: taskError("UPSTREAM_ERROR", "Mivo message content not initialized yet (404); retrying poll", true, { httpStatus: 404 }),
        };
      }

      return classifyPollStatus({ ...toReply(res), status: res.status }, ctx, parseRetryAfter(res.headers, ctx.now()), "Mivo HTTP");
    },
  };
}

export default mivoDriver;
