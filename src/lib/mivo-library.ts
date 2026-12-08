import { type MivoAuthGrant, ensureValidMivoApiKey, resolveMivoApiBaseUrl } from "./mivo-auth";
import { isMivoConfigured } from "./settings-storage";
import { studioFetch } from "./studio-logger";
import type { MivoConnectionConfig } from "./studio-types";

export type MivoAssetFileType = "image" | "video" | "model" | "audio";
export type MivoAssetProviderFilter = "all" | "generate" | "upload";

export interface MivoLibraryItem {
  fileId: string;
  name: string;
  createTime: string;
  dateGroup: string;
  imagePath: string;
  thumbnailPath: string;
  isFavorite: boolean;
  contentType: string;
  source: string;
  size: number;
  projectName?: string;
  /** 签名后的缩略图 URL（供网格快速渲染） */
  thumbUrl?: string;
  /** 签名后的原图/原文件 URL（供选中预览与 Vision LLM 看图） */
  signedUrl?: string;
}

export interface MivoLibraryQuery {
  fileType: MivoAssetFileType;
  provider?: MivoAssetProviderFilter;
  isFavorite?: boolean;
  limit?: number;
  offset?: number;
}

export interface MivoLibraryPage {
  items: MivoLibraryItem[];
  hasMore: boolean;
}

interface TokenEntry {
  token: string;
  expiresAtMs: number;
}

interface SignedUrlEntry {
  url: string;
  expiresAtMs: number;
}

const tokenCache = new Map<string, TokenEntry>();
const tokenInflight = new Map<string, Promise<string>>();
const signedUrlCache = new Map<string, SignedUrlEntry>();
/** 反向映射：已签名的外部 URL → 24 位 Mivo fileId，供执行期零网络开销直通，免重复上传 */
const signedUrlToFileId = new Map<string, string>();
/** 已知 Mivo 文件字节大小映射（来自 /ress/refer 资产库元数据） */
const fileSizeById = new Map<string, number>();

const MIVO_IMAGE_COMPACT_THRESHOLD_BYTES = 6 * 1024 * 1024;
const TOKEN_BUFFER_MS = 60_000;
const DEFAULT_TOKEN_TTL_MS = 25 * 60_000;
const SIGNED_URL_TTL_MS = 30 * 60_000;

export function rememberMivoFileIdForUrl(url: string, fileId: string): void {
  if (!url || !fileId) return;
  signedUrlToFileId.set(url.trim(), fileId.trim());
}

export function lookupMivoFileIdByUrl(url: string): string | undefined {
  return signedUrlToFileId.get(url.trim());
}

export function rememberMivoFileSize(fileId: string, bytes: number): void {
  if (!fileId || !Number.isFinite(bytes) || bytes <= 0) return;
  fileSizeById.set(fileId.trim(), bytes);
}

export function lookupMivoFileSizeById(fileId: string): number | undefined {
  return fileSizeById.get(fileId.trim());
}

function parseExpiresAtMs(raw: unknown, now: number): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw > 1e12 ? raw : raw * 1000;
  }
  if (typeof raw === "string" && raw.trim()) {
    const ms = Date.parse(raw);
    if (Number.isFinite(ms)) return ms;
  }
  return now + DEFAULT_TOKEN_TTL_MS;
}

async function getSessionToken(
  cfg: MivoConnectionConfig,
  opts?: {
    forceRefresh?: boolean;
    signal?: AbortSignal;
    onGrantRenewed?: (grant: MivoAuthGrant) => void;
  },
): Promise<string> {
  const baseUrl = resolveMivoApiBaseUrl(cfg);
  const apiKey = await ensureValidMivoApiKey({
    getConfig: () => cfg,
    persistGrant: (grant) => opts?.onGrantRenewed?.(grant),
  });
  if (!baseUrl || !apiKey) {
    throw new Error("请先点击「连接 Mivo」完成授权");
  }

  const cacheKey = `${baseUrl}\0${apiKey}`;
  const now = Date.now();
  if (!opts?.forceRefresh) {
    const cached = tokenCache.get(cacheKey);
    if (cached && cached.expiresAtMs - TOKEN_BUFFER_MS > now) {
      return cached.token;
    }
    const inflight = tokenInflight.get(cacheKey);
    if (inflight) return inflight;
  }

  const exchange = async (keyToUse: string) =>
    studioFetch(`${baseUrl}/state/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey: keyToUse }),
      signal: opts?.signal,
    });

  const work = (async () => {
    let activeKey = apiKey;
    let resp = await exchange(activeKey);
    if (resp.status === 401 && cfg.ticket) {
      activeKey = await ensureValidMivoApiKey({
        getConfig: () => cfg,
        persistGrant: (grant) => opts?.onGrantRenewed?.(grant),
        rejectedKey: activeKey,
      });
      resp = await exchange(activeKey);
    }
    const text = await resp.text();
    if (!resp.ok) {
      throw new Error(`Mivo 鉴权失败 (HTTP ${resp.status}): ${text.slice(0, 160)}`);
    }
    const json = JSON.parse(text) as Record<string, unknown>;
    const token =
      (typeof json.session === "string" && json.session) ||
      (typeof json.access_token === "string" && json.access_token) ||
      (typeof json.token === "string" && json.token) ||
      "";
    if (!token) {
      throw new Error("Mivo /state/token 未返回有效 session token");
    }
    tokenCache.set(`${baseUrl}\0${activeKey}`, {
      token,
      expiresAtMs: parseExpiresAtMs(json.expiresAt, Date.now()),
    });
    return token;
  })();

  tokenInflight.set(cacheKey, work);
  try {
    return await work;
  } finally {
    if (tokenInflight.get(cacheKey) === work) {
      tokenInflight.delete(cacheKey);
    }
  }
}

function mergeGrantIntoConfig(
  cfg: MivoConnectionConfig,
  grant: MivoAuthGrant,
): MivoConnectionConfig {
  return {
    ...cfg,
    origin: grant.origin,
    ticket: grant.ticket,
    key: grant.key,
    apiKey: grant.key.apiKey,
  };
}

async function fetchWithMivoAuth(
  cfg: MivoConnectionConfig,
  pathWithQuery: string,
  opts?: { signal?: AbortSignal; onGrantRenewed?: (grant: MivoAuthGrant) => void },
): Promise<Response> {
  let activeCfg = cfg;
  const onGrantRenewed = (grant: MivoAuthGrant) => {
    activeCfg = mergeGrantIntoConfig(activeCfg, grant);
    opts?.onGrantRenewed?.(grant);
  };
  const baseUrl = resolveMivoApiBaseUrl(activeCfg);
  const url = `${baseUrl}${pathWithQuery.startsWith("/") ? "" : "/"}${pathWithQuery}`;
  let token = await getSessionToken(activeCfg, {
    forceRefresh: false,
    signal: opts?.signal,
    onGrantRenewed,
  });
  let resp = await studioFetch(url, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
    signal: opts?.signal,
  });
  if (resp.status === 401) {
    token = await getSessionToken(activeCfg, {
      forceRefresh: true,
      signal: opts?.signal,
      onGrantRenewed,
    });
    resp = await studioFetch(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      signal: opts?.signal,
    });
  }
  return resp;
}

/**
 * 调用 GET {BASE_URL}/file/signUrl/{fileId} 获取签名 URL（可选缩略图 style），内置内存缓存。
 */
export async function signMivoFileUrl(
  cfg: MivoConnectionConfig,
  fileId: string,
  opts?: {
    style?: string;
    signal?: AbortSignal;
    onGrantRenewed?: (grant: MivoAuthGrant) => void;
  },
): Promise<string | null> {
  const baseUrl = resolveMivoApiBaseUrl(cfg);
  const style = opts?.style?.trim() || "";
  const cacheKey = `${baseUrl}\0${fileId}\0${style}`;
  const cached = signedUrlCache.get(cacheKey);
  if (cached && cached.expiresAtMs > Date.now()) {
    return cached.url;
  }

  const query = style ? `?style=${encodeURIComponent(style)}` : "";
  try {
    const resp = await fetchWithMivoAuth(
      cfg,
      `/file/signUrl/${encodeURIComponent(fileId)}${query}`,
      { signal: opts?.signal, onGrantRenewed: opts?.onGrantRenewed },
    );
    if (!resp.ok) return null;
    const rawText = (await resp.text()).trim();
    if (!rawText) return null;

    let signed: string | null = null;
    try {
      const parsed = JSON.parse(rawText) as unknown;
      if (typeof parsed === "string" && parsed.trim()) {
        signed = parsed.trim();
      } else if (parsed && typeof parsed === "object") {
        const obj = parsed as Record<string, unknown>;
        const candidate = obj.url ?? obj.signedUrl ?? obj.signed_url ?? obj.data;
        if (typeof candidate === "string" && candidate.trim()) {
          signed = candidate.trim();
        }
      }
    } catch {
      if (/^(?:https?:)?\/\//i.test(rawText)) {
        signed = rawText;
      }
    }

    if (signed?.startsWith("//")) {
      signed = `https:${signed}`;
    }

    if (signed) {
      signedUrlCache.set(cacheKey, { url: signed, expiresAtMs: Date.now() + SIGNED_URL_TTL_MS });
      rememberMivoFileIdForUrl(signed, fileId);
      return signed;
    }
    return null;
  } catch {
    return null;
  }
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      const item = items[idx];
      if (item !== undefined) {
        await worker(item);
      }
    }
  });
  await Promise.all(runners);
}

interface RawRessGroup {
  date?: string;
  images?: Array<{
    fileId?: string;
    name?: string;
    createTime?: string;
    image?: string;
    thumbnail?: string;
    isFavorite?: boolean;
    contentType?: string;
    source?: string;
    size?: number;
    projectName?: string;
  }>;
}

/**
 * 查询 Mivo 资产库参考素材列表（GET {BASE_URL}/ress/refer），
 * 并批量换取图片缩略图签名链接供浏览器直接展示。
 */
export async function fetchMivoAssetLibrary(
  cfg: MivoConnectionConfig,
  query: MivoLibraryQuery,
  opts?: { signal?: AbortSignal; onGrantRenewed?: (grant: MivoAuthGrant) => void },
): Promise<MivoLibraryPage> {
  if (!isMivoConfigured(cfg)) {
    throw new Error("尚未连接 Mivo，请先点击「连接 Mivo」");
  }

  const limit = query.limit ?? 30;
  const offset = query.offset ?? 0;
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
    fileType: query.fileType,
    isFavorite: query.isFavorite ? "true" : "false",
  });
  if (query.provider && query.provider !== "all") {
    params.set("provider", query.provider);
  }

  let activeCfg = cfg;
  const onGrantRenewed = (grant: MivoAuthGrant) => {
    activeCfg = mergeGrantIntoConfig(activeCfg, grant);
    opts?.onGrantRenewed?.(grant);
  };

  const resp = await fetchWithMivoAuth(activeCfg, `/ress/refer?${params.toString()}`, {
    signal: opts?.signal,
    onGrantRenewed,
  });
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`加载 Mivo 资产库失败 (HTTP ${resp.status}): ${text.slice(0, 180)}`);
  }

  const groups = JSON.parse(text) as RawRessGroup[];
  const items: MivoLibraryItem[] = [];
  if (Array.isArray(groups)) {
    for (const group of groups) {
      const dateGroup = group.date || "最近";
      for (const raw of group.images ?? []) {
        if (!raw.fileId) continue;
        const size = typeof raw.size === "number" ? raw.size : 0;
        if (size > 0) {
          rememberMivoFileSize(raw.fileId, size);
        }
        items.push({
          fileId: raw.fileId,
          name: raw.name || `${raw.fileId.slice(0, 8)}`,
          createTime: raw.createTime || dateGroup,
          dateGroup,
          imagePath: raw.image || `/file/image/${raw.fileId}`,
          thumbnailPath: raw.thumbnail || `/file/thumbnail/${raw.fileId}`,
          isFavorite: Boolean(raw.isFavorite),
          contentType: raw.contentType || "",
          source: raw.source || "generate",
          size,
          projectName: raw.projectName || undefined,
        });
      }
    }
  }

  // 对图片类素材并发换取轻量缩略图签名 URL（w_480），避免浏览器直连缺 Bearer 报 401
  if (query.fileType === "image" && items.length > 0) {
    await runWithConcurrency(items, 6, async (item) => {
      if (opts?.signal?.aborted) return;
      const thumb =
        (await signMivoFileUrl(activeCfg, item.fileId, {
          style: "resize,w_480",
          signal: opts?.signal,
          onGrantRenewed,
        })) ??
        (await signMivoFileUrl(activeCfg, item.fileId, {
          signal: opts?.signal,
          onGrantRenewed,
        }));
      if (thumb) {
        item.thumbUrl = thumb;
      }
    });
  }

  return {
    items,
    hasMore: items.length >= limit,
  };
}

/**
 * 选中某条 Mivo 资产时换取高清签名 URL（供预览与公网 Vision LLM 使用），
 * 同时绑定 `signedUrl -> fileId` 与文件体积；若图片本身 > 6MB，则优先换取 Mivo 1600 预览图给 Vision LLM 与预览使用，
 * 下游 Mivo 能力执行时 `mivoArtifactPlugin` 会自动把 1600 预览图重新入库为轻量 fileId。
 */
export async function resolveMivoAssetForUse(
  cfg: MivoConnectionConfig,
  item: MivoLibraryItem,
  onGrantRenewed?: (grant: MivoAuthGrant) => void,
): Promise<{ url: string; fileId: string }> {
  if (item.size > 0) {
    rememberMivoFileSize(item.fileId, item.size);
  }
  const isImage =
    item.contentType.startsWith("image/") ||
    item.imagePath.includes("/file/image/") ||
    (!item.contentType &&
      !item.imagePath.includes("/file/video/") &&
      !item.imagePath.includes("/file/model/"));
  const oversizedImage = isImage && item.size > MIVO_IMAGE_COMPACT_THRESHOLD_BYTES;

  const signed =
    (oversizedImage
      ? ((await signMivoFileUrl(cfg, item.fileId, { style: "resize,l_1600", onGrantRenewed })) ??
        (await signMivoFileUrl(cfg, item.fileId, { style: "resize,w_1600", onGrantRenewed })))
      : null) ??
    item.signedUrl ??
    (await signMivoFileUrl(cfg, item.fileId, { onGrantRenewed })) ??
    item.thumbUrl ??
    `${resolveMivoApiBaseUrl(cfg)}${item.imagePath}`;
  rememberMivoFileIdForUrl(signed, item.fileId);
  return { url: signed, fileId: item.fileId };
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
