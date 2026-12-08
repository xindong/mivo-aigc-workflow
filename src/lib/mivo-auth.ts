import { studioFetch, studioLog } from "./studio-logger";
import type { MivoAppKey, MivoAppTicket, MivoConnectionConfig } from "./studio-types";

export const DEFAULT_MIVO_ORIGIN = (
  import.meta.env.VITE_MIVO_ORIGIN || "https://aigc.xindong.com"
).replace(/\/+$/, "");

export const MIVO_AUTH_CALLBACK_PATH = "/auth/callback/mivo-workflow";
const PENDING_AUTH_STORAGE_KEY = "mivo-aigc-workflow.auth-pending.v1";
const AUTH_BROADCAST_CHANNEL = "mivo-aigc-workflow.auth-channel";

interface PendingAuthFlow {
  state: string;
  codeVerifier: string;
  origin: string;
  createdAt: number;
}

export interface MivoAuthGrant {
  origin: string;
  ticket: MivoAppTicket;
  key: MivoAppKey;
  refreshPending?: boolean;
}

export type MivoAuthCallbackOutcome =
  | { ok: true; grant: MivoAuthGrant }
  | { ok: false; message: string };

let serialQueue: Promise<unknown> = Promise.resolve();
function serialize<T>(work: () => Promise<T>): Promise<T> {
  const result = serialQueue.then(work);
  serialQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

class MivoAuthHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function normalizeOrigin(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return DEFAULT_MIVO_ORIGIN;
  return trimmed.replace(/\/api\/v1$/i, "");
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1";
}

/**
 * 计算前端发 HTTP 请求时应使用的 Mivo Origin：
 * - 在本地 loopback（Vite dev/preview）下访问默认 Mivo Origin 时自动走同源 `/mivo-proxy`，彻底规避浏览器 CORS 拦截；
 * - 其他情况直连目标 origin。
 */
export function resolveMivoFetchOrigin(origin?: string): string {
  const targetOrigin = normalizeOrigin(origin || DEFAULT_MIVO_ORIGIN);
  if (
    typeof window !== "undefined" &&
    isLoopbackHost(window.location.hostname) &&
    targetOrigin === DEFAULT_MIVO_ORIGIN &&
    import.meta.env.VITE_MIVO_DIRECT !== "true"
  ) {
    return `${window.location.origin}/mivo-proxy`;
  }
  return targetOrigin;
}

export function resolveMivoApiBaseUrl(cfg: MivoConnectionConfig): string {
  if (cfg.baseUrl.trim()) {
    const clean = cfg.baseUrl.trim().replace(/\/+$/, "");
    // 若用户显式保存了与默认同源的 API URL 且处于本地 Vite dev，同样走同源代理防 CORS
    if (
      typeof window !== "undefined" &&
      isLoopbackHost(window.location.hostname) &&
      clean === `${DEFAULT_MIVO_ORIGIN}/api/v1` &&
      import.meta.env.VITE_MIVO_DIRECT !== "true"
    ) {
      return `${window.location.origin}/mivo-proxy/api/v1`;
    }
    return clean;
  }
  return `${resolveMivoFetchOrigin(cfg.origin)}/api/v1`;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function utf8ToBase64Url(text: string): string {
  return bytesToBase64Url(new TextEncoder().encode(text));
}

function randomBase64Url(byteLength = 32): string {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToBase64Url(buf);
}

async function sha256Base64Url(ascii: string): Promise<string> {
  const data = new TextEncoder().encode(ascii);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return bytesToBase64Url(new Uint8Array(hash));
}

function validateTicket(raw: Partial<MivoAppTicket>): MivoAppTicket {
  if (
    !raw ||
    typeof raw.accessToken !== "string" ||
    !raw.accessToken ||
    typeof raw.refreshToken !== "string" ||
    !raw.refreshToken ||
    !Number.isFinite(raw.expiresAt) ||
    !Number.isFinite(raw.refreshExpiresAt)
  ) {
    throw new Error("Mivo 返回的登录票据格式无效");
  }
  return raw as MivoAppTicket;
}

function validateKey(raw: Partial<MivoAppKey>): MivoAppKey {
  if (
    !raw ||
    typeof raw.apiKey !== "string" ||
    !raw.apiKey.startsWith("mivo_") ||
    !Number.isFinite(raw.expiresAt) ||
    !Number.isFinite(raw.renewAfter)
  ) {
    throw new Error("Mivo 返回的凭证 Key 格式无效");
  }
  return raw as MivoAppKey;
}

async function postAuthEndpoint<T>(
  origin: string,
  endpoint: "/token" | "/refresh" | "/credentials" | "/revoke",
  body: object,
  accessToken?: string,
): Promise<T> {
  const fetchOrigin = resolveMivoFetchOrigin(origin);
  const resp = await studioFetch(`${fetchOrigin}/auth/app${endpoint}`, {
    method: "POST",
    credentials: "omit",
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (resp.status === 204) {
    return undefined as T;
  }
  const text = await resp.text();
  if (!resp.ok) {
    throw new MivoAuthHttpError(
      resp.status,
      `Mivo 授权接口异常 (HTTP ${resp.status}): ${text.slice(0, 140)}`,
    );
  }
  return JSON.parse(text) as T;
}

function savePendingAuth(flow: PendingAuthFlow): void {
  window.localStorage.setItem(PENDING_AUTH_STORAGE_KEY, JSON.stringify(flow));
}

function readPendingAuth(): PendingAuthFlow | null {
  try {
    const raw = window.localStorage.getItem(PENDING_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingAuthFlow;
    if (!parsed.state || !parsed.codeVerifier || !parsed.origin) return null;
    // 5 分钟超时保护
    if (Date.now() - parsed.createdAt > 5 * 60_000) {
      window.localStorage.removeItem(PENDING_AUTH_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function clearPendingAuth(): void {
  try {
    window.localStorage.removeItem(PENDING_AUTH_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function isMivoCallbackPage(): boolean {
  return typeof window !== "undefined" && window.location.pathname === MIVO_AUTH_CALLBACK_PATH;
}

/**
 * 启动 Mivo 一键登录（PKCE + loopback callback）：
 * - 优先以小弹窗打开 Mivo 官方登录页，回调完成自动关闭并广播给主窗口；
 * - 若弹窗被浏览器拦截，无缝降级为同页跳转。
 */
export async function startMivoOneClickLogin(
  originInput: string | undefined,
  callbacks: {
    onSuccess: (grant: MivoAuthGrant) => void;
    onError: (message: string) => void;
  },
): Promise<{ cancel: () => void }> {
  const origin = normalizeOrigin(originInput || DEFAULT_MIVO_ORIGIN);
  if (!isLoopbackHost(window.location.hostname)) {
    throw new Error(
      `当前访问地址（${window.location.hostname}）非本地回环域名，Mivo Loopback 一键登录仅支持 127.0.0.1 / localhost；可在下方展开手动填写凭证`,
    );
  }

  const state = randomBase64Url(32);
  const codeVerifier = randomBase64Url(32);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const callbackUrl = `${window.location.origin}${MIVO_AUTH_CALLBACK_PATH}`;

  savePendingAuth({ state, codeVerifier, origin, createdAt: Date.now() });

  const configPayload = utf8ToBase64Url(
    JSON.stringify({
      callbackType: "loopback",
      callbackUrl,
      state,
      codeChallenge,
    }),
  );
  const loginUrl = `${origin}/auth/app/login?config=${encodeURIComponent(configPayload)}`;

  let settled = false;
  let popup: Window | null = null;
  let pollTimer = 0;
  let timeoutTimer = 0;
  const channel =
    typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(AUTH_BROADCAST_CHANNEL) : null;

  const cleanup = () => {
    window.clearInterval(pollTimer);
    window.clearTimeout(timeoutTimer);
    window.removeEventListener("message", onMessage);
    channel?.close();
  };

  const finish = (outcome: MivoAuthCallbackOutcome) => {
    if (settled) return;
    settled = true;
    cleanup();
    clearPendingAuth();
    if (outcome.ok) {
      callbacks.onSuccess(outcome.grant);
    } else {
      callbacks.onError(outcome.message);
    }
  };

  const onMessage = (ev: MessageEvent) => {
    if (ev.origin !== window.location.origin) return;
    const data = ev.data as { type?: string; outcome?: MivoAuthCallbackOutcome } | null;
    if (data?.type === "mivo-auth-result" && data.outcome) {
      finish(data.outcome);
    }
  };

  window.addEventListener("message", onMessage);
  if (channel) {
    channel.onmessage = (ev: MessageEvent) => {
      const data = ev.data as { type?: string; outcome?: MivoAuthCallbackOutcome } | null;
      if (data?.type === "mivo-auth-result" && data.outcome) {
        finish(data.outcome);
      }
    };
  }

  const width = 540;
  const height = 700;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
  popup = window.open(
    loginUrl,
    "mivo-oneclick-auth",
    `width=${width},height=${height},left=${left},top=${top}`,
  );

  if (!popup) {
    // 浏览器拦截弹窗时降级为当前窗口跳转，回调后自动返回
    cleanup();
    window.location.assign(loginUrl);
    return { cancel: () => clearPendingAuth() };
  }

  pollTimer = window.setInterval(() => {
    if (popup?.closed && !settled) {
      // 给 BroadcastChannel 300ms 缓冲避免刚发完消息关闭窗口被误判为取消
      window.setTimeout(() => {
        if (!settled) {
          finish({ ok: false, message: "登录窗口已关闭，如需连接请再次点击「连接 Mivo」" });
        }
      }, 300);
    }
  }, 500);

  timeoutTimer = window.setTimeout(() => {
    if (!settled) {
      try {
        popup?.close();
      } catch {
        // ignore
      }
      finish({ ok: false, message: "Mivo 登录超时，请重试" });
    }
  }, 180_000);

  return {
    cancel: () => {
      if (settled) return;
      settled = true;
      cleanup();
      clearPendingAuth();
      try {
        popup?.close();
      } catch {
        // ignore
      }
    },
  };
}

const inflightCallbacks = new Map<string, Promise<MivoAuthCallbackOutcome>>();

/**
 * 在 `/auth/callback/mivo-workflow?code=...&state=...` 页面执行一次性换票与领 Key，
 * 并通过 postMessage + BroadcastChannel 回传给主窗口。
 * 按 query 幂等去重，避免 React StrictMode 双挂载重复消费一次性 pending 态。
 */
export function completeMivoAuthCallback(): Promise<MivoAuthCallbackOutcome> {
  const key = window.location.search || "__empty__";
  const existing = inflightCallbacks.get(key);
  if (existing) return existing;

  const task = runMivoAuthCallback();
  inflightCallbacks.set(key, task);
  return task;
}

async function runMivoAuthCallback(): Promise<MivoAuthCallbackOutcome> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  const returnedState = params.get("state");
  const pending = readPendingAuth();

  const broadcast = (outcome: MivoAuthCallbackOutcome) => {
    try {
      window.opener?.postMessage({ type: "mivo-auth-result", outcome }, window.location.origin);
    } catch {
      // ignore
    }
    try {
      if (typeof BroadcastChannel !== "undefined") {
        const ch = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
        ch.postMessage({ type: "mivo-auth-result", outcome });
        ch.close();
      }
    } catch {
      // ignore
    }
  };

  if (!code || !returnedState || !pending || pending.state !== returnedState) {
    const outcome: MivoAuthCallbackOutcome = {
      ok: false,
      message: "Mivo 登录回调校验失败或已过期，请返回主页面重新点击「连接 Mivo」",
    };
    clearPendingAuth();
    broadcast(outcome);
    return outcome;
  }

  clearPendingAuth();
  try {
    const appTicket = validateTicket(
      await postAuthEndpoint<MivoAppTicket>(pending.origin, "/token", {
        code,
        state: returnedState,
        codeVerifier: pending.codeVerifier,
      }),
    );
    const appKey = validateKey(
      await postAuthEndpoint<MivoAppKey>(pending.origin, "/credentials", {}, appTicket.accessToken),
    );
    const outcome: MivoAuthCallbackOutcome = {
      ok: true,
      grant: {
        origin: pending.origin,
        ticket: appTicket,
        key: appKey,
      },
    };
    broadcast(outcome);
    return outcome;
  } catch (err) {
    const outcome: MivoAuthCallbackOutcome = {
      ok: false,
      message: err instanceof Error ? err.message : "换取 Mivo 登录凭证失败，请重试",
    };
    broadcast(outcome);
    return outcome;
  }
}

/**
 * 获取当前有效 Mivo API Key；若命中自动续签窗口（renewAfter / expiresAt）或被上游 401 拒绝，
 * 自动串行执行 `/auth/app/refresh` → `/auth/app/credentials` 静默续签并回调持久化。
 */
export async function ensureValidMivoApiKey(opts: {
  getConfig: () => MivoConnectionConfig;
  persistGrant: (grant: MivoAuthGrant) => void;
  rejectedKey?: string;
  forceRenew?: boolean;
}): Promise<string> {
  return serialize(async () => {
    const cfg = opts.getConfig();

    // 手动粘贴模式（无 OAuth ticket 时直接返回手填 apiKey）
    if (!cfg.ticket) {
      const manualKey = cfg.apiKey.trim();
      if (!manualKey) {
        throw new Error("尚未连接 Mivo，请先点击「连接 Mivo」完成授权");
      }
      return manualKey;
    }

    const origin = normalizeOrigin(cfg.origin || DEFAULT_MIVO_ORIGIN);
    const now = Date.now();
    const currentKey = cfg.key;
    let currentTicket = cfg.ticket;

    if (
      !opts.forceRenew &&
      currentKey &&
      currentKey.apiKey !== opts.rejectedKey &&
      Math.min(currentKey.expiresAt, currentKey.renewAfter) > now
    ) {
      return currentKey.apiKey;
    }

    const doRefresh = async (): Promise<MivoAppTicket> => {
      if (currentTicket.refreshExpiresAt <= Date.now()) {
        throw new Error("Mivo 登录授权已过期，请点击「重新连接 Mivo」");
      }
      const nextTicket = validateTicket(
        await postAuthEndpoint<MivoAppTicket>(origin, "/refresh", {
          refreshToken: currentTicket.refreshToken,
        }),
      );
      currentTicket = nextTicket;
      return nextTicket;
    };

    const doFetchKey = async (t: MivoAppTicket): Promise<MivoAppKey> =>
      validateKey(await postAuthEndpoint<MivoAppKey>(origin, "/credentials", {}, t.accessToken));

    let refreshed = false;
    if (currentTicket.expiresAt <= Date.now() || opts.forceRenew) {
      await doRefresh();
      refreshed = true;
    }

    let nextKey: MivoAppKey;
    try {
      nextKey = await doFetchKey(currentTicket);
    } catch (err) {
      if (!(err instanceof MivoAuthHttpError) || err.status !== 401) {
        throw err;
      }
      if (refreshed) {
        throw new Error("Mivo 登录已失效，请重新点击「连接 Mivo」");
      }
      await doRefresh();
      nextKey = await doFetchKey(currentTicket);
    }

    opts.persistGrant({
      origin,
      ticket: currentTicket,
      key: nextKey,
    });
    studioLog.info("auth", "Mivo 凭证自动续签成功", {
      meta: { origin, expiresAt: new Date(nextKey.expiresAt).toISOString() },
    });
    return nextKey.apiKey;
  });
}

/** 撤销远端 Mivo 授权 grant（忽略网络失败，确保本地一定可安全断开） */
export async function revokeMivoGrant(cfg: MivoConnectionConfig): Promise<void> {
  if (!cfg.ticket?.refreshToken) return;
  const origin = normalizeOrigin(cfg.origin || DEFAULT_MIVO_ORIGIN);
  try {
    await postAuthEndpoint<void>(origin, "/revoke", {
      refreshToken: cfg.ticket.refreshToken,
    });
  } catch {
    // 忽略远端撤销失败，本地仍彻底清除凭据
  }
}
