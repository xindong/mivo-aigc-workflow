export type StudioLogLevel = "debug" | "info" | "warn" | "error";

export type StudioLogScope = "http" | "llm" | "router" | "workflow" | "mivo" | "auth" | "ui";

export interface StudioLogEntry {
  id: number;
  ts: string;
  level: StudioLogLevel;
  scope: StudioLogScope;
  message: string;
  durationMs?: number;
  meta?: Record<string, unknown>;
}

const MAX_ENTRIES = 500;
const SENSITIVE_KEY_RE =
  /^(authorization|apikey|api_key|accesstoken|access_token|refreshtoken|refresh_token|token|secret|password|codeverifier|code_verifier)$/i;

let seq = 0;
let entries: StudioLogEntry[] = [];
const listeners = new Set<() => void>();
let devQueue: StudioLogEntry[] = [];
let flushTimer: number | null = null;
let globalHooksInstalled = false;

function isDevEnv(): boolean {
  try {
    return Boolean(typeof window !== "undefined" && import.meta.env?.DEV);
  } catch {
    return false;
  }
}

function redactString(input: string): string {
  return input
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, "$1[REDACTED]")
    .replace(/\b(mivo_[A-Za-z0-9_-]{4})[A-Za-z0-9_-]{6,}\b/g, "$1***")
    .replace(/\b(sk-[A-Za-z0-9_-]{4})[A-Za-z0-9_-]{6,}\b/g, "$1***");
}

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    const clean = redactString(value);
    return clean.length > 800 ? `${clean.slice(0, 800)}…(${clean.length} chars)` : clean;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactString(value.message),
      stack: value.stack ? redactString(value.stack.split("\n").slice(0, 6).join("\n")) : undefined,
    };
  }
  if (depth >= 4) return "[max-depth]";
  if (Array.isArray(value)) {
    const slice = value.slice(0, 20).map((item) => sanitizeValue(item, depth + 1));
    if (value.length > 20) slice.push(`…(+${value.length - 20} items)`);
    return slice;
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeValue(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const cleaned = sanitizeValue(meta, 0);
  return typeof cleaned === "object" && cleaned !== null && !Array.isArray(cleaned)
    ? (cleaned as Record<string, unknown>)
    : undefined;
}

function notify(): void {
  for (const fn of listeners) {
    fn();
  }
}

function flushDevQueue(): void {
  flushTimer = null;
  if (!isDevEnv() || devQueue.length === 0) {
    devQueue = [];
    return;
  }
  const batch = devQueue;
  devQueue = [];
  try {
    void globalThis.fetch
      .call(globalThis, "/__dev-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(batch),
        keepalive: true,
      })
      .catch(() => {
        // 忽略开发态日志落盘网络错误
      });
  } catch {
    // ignore
  }
}

function scheduleDevFlush(): void {
  if (!isDevEnv() || flushTimer !== null) return;
  flushTimer = window.setTimeout(flushDevQueue, 180);
}

export function logStudio(
  level: StudioLogLevel,
  scope: StudioLogScope,
  message: string,
  opts?: { durationMs?: number; meta?: Record<string, unknown> },
): StudioLogEntry {
  const entry: StudioLogEntry = {
    id: ++seq,
    ts: new Date().toISOString(),
    level,
    scope,
    message: redactString(message),
    ...(opts?.durationMs !== undefined ? { durationMs: Math.round(opts.durationMs) } : {}),
    ...(opts?.meta ? { meta: sanitizeMeta(opts.meta) } : {}),
  };

  entries =
    entries.length >= MAX_ENTRIES
      ? [...entries.slice(-(MAX_ENTRIES - 1)), entry]
      : [...entries, entry];
  notify();

  if (isDevEnv()) {
    devQueue.push(entry);
    scheduleDevFlush();
  }

  return entry;
}

export const studioLog = {
  debug: (scope: StudioLogScope, message: string, meta?: Record<string, unknown>) =>
    logStudio("debug", scope, message, { meta }),
  info: (
    scope: StudioLogScope,
    message: string,
    opts?: { durationMs?: number; meta?: Record<string, unknown> },
  ) => logStudio("info", scope, message, opts),
  warn: (
    scope: StudioLogScope,
    message: string,
    opts?: { durationMs?: number; meta?: Record<string, unknown> },
  ) => logStudio("warn", scope, message, opts),
  error: (
    scope: StudioLogScope,
    message: string,
    opts?: { durationMs?: number; meta?: Record<string, unknown> },
  ) => logStudio("error", scope, message, opts),
};

export function getStudioLogsSnapshot(): StudioLogEntry[] {
  return entries;
}

export function subscribeStudioLogs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function clearStudioLogs(): void {
  entries = [];
  devQueue = [];
  notify();
  if (isDevEnv()) {
    try {
      void globalThis.fetch.call(globalThis, "/__dev-log", { method: "DELETE" }).catch(() => {
        // ignore
      });
    } catch {
      // ignore
    }
  }
}

export function formatStudioLogsForCopy(list: StudioLogEntry[] = entries): string {
  return list
    .map((e) => {
      const time = e.ts.slice(11, 23);
      const dur = e.durationMs !== undefined ? ` (${e.durationMs}ms)` : "";
      const meta = e.meta ? ` ${JSON.stringify(e.meta)}` : "";
      return `[${time}] [${e.level.toUpperCase()}] [${e.scope}] ${e.message}${dur}${meta}`;
    })
    .join("\n");
}

export function installGlobalErrorLogging(): void {
  if (globalHooksInstalled || typeof window === "undefined") return;
  globalHooksInstalled = true;

  window.addEventListener("error", (ev) => {
    studioLog.error("ui", ev.message || "未捕获窗口异常", {
      meta: {
        filename: ev.filename,
        lineno: ev.lineno,
        colno: ev.colno,
        error: ev.error,
      },
    });
  });

  window.addEventListener("unhandledrejection", (ev) => {
    const reason = ev.reason;
    const msg = reason instanceof Error ? reason.message : String(reason);
    studioLog.error("ui", `未捕获 Promise 拒绝：${msg}`, {
      meta: { reason },
    });
  });
}

function inferHttpScope(url: string): StudioLogScope {
  if (/\/auth\/app\//i.test(url)) return "auth";
  if (/\/chat\/completions/i.test(url)) return "llm";
  if (/\/mivo-proxy\/|\/api\/v1\/(state|ress|file|task|ability|image|video|model|3d)/i.test(url)) {
    return "mivo";
  }
  return "http";
}

function sanitizeUrlForLog(rawUrl: string): string {
  try {
    const parsed = new URL(
      rawUrl,
      typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1",
    );
    for (const key of [
      "code",
      "token",
      "apiKey",
      "api_key",
      "key",
      "signature",
      "OSSAccessKeyId",
    ]) {
      if (parsed.searchParams.has(key)) {
        parsed.searchParams.set(key, "[REDACTED]");
      }
    }
    return parsed.toString();
  } catch {
    return redactString(rawUrl);
  }
}

function extractRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

/**
 * 浏览器安全绑定 + 全链路可观测 `fetch`：
 * 1. 始终以 `globalThis.fetch.call(globalThis, ...)` 调用，彻底根治 SDK 持有 detached fetch
 *    在浏览器抛 `TypeError: Failed to execute 'fetch' on 'Window': Illegal invocation` 的问题；
 * 2. 自动采集请求方法、路径、耗时、状态码及错误摘要，脱敏写入日志系统与 `.logs/studio-dev.log`。
 */
export const studioFetch: typeof fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const rawUrl = extractRequestUrl(input);
  // 跳过日志落盘接口本身避免递归
  if (rawUrl.includes("/__dev-log")) {
    return globalThis.fetch.call(globalThis, input, init);
  }

  const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
  const scope = inferHttpScope(rawUrl);
  const safeUrl = sanitizeUrlForLog(rawUrl);
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();

  let reqModel: string | undefined;
  if (scope === "llm" && typeof init?.body === "string") {
    try {
      const parsed = JSON.parse(init.body) as { model?: string; response_format?: unknown };
      reqModel = parsed.model;
    } catch {
      // ignore
    }
  }

  try {
    const resp = await globalThis.fetch.call(globalThis, input, init);
    const durationMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;

    if (!resp.ok) {
      let bodySnippet = "";
      try {
        bodySnippet = (await resp.clone().text()).slice(0, 320);
      } catch {
        // ignore clone failure
      }
      studioLog.error(scope, `${method} ${resp.status} ${safeUrl}`, {
        durationMs,
        meta: {
          status: resp.status,
          statusText: resp.statusText,
          ...(reqModel ? { model: reqModel } : {}),
          body: bodySnippet || undefined,
        },
      });
    } else {
      studioLog.info(scope, `${method} ${resp.status} ${safeUrl}`, {
        durationMs,
        meta: {
          status: resp.status,
          ...(reqModel ? { model: reqModel } : {}),
        },
      });
    }
    return resp;
  } catch (err) {
    const durationMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
    const msg = err instanceof Error ? err.message : String(err);
    studioLog.error(scope, `${method} NETWORK_ERROR ${safeUrl}: ${msg}`, {
      durationMs,
      meta: {
        ...(reqModel ? { model: reqModel } : {}),
        error: err,
      },
    });
    throw err;
  }
};
