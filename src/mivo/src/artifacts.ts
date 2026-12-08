/**
 * 可选挂载的 Mivo 双向素材管道插件（符合 @miragari/async-exec 的 ArtifactHooks 协议）。
 *
 * 零 node:* 依赖，仅使用标准 fetch / FormData / Blob，可在 Node 20+、浏览器与插件沙箱中使用：
 *
 *   const executor = await createExecutor(
 *     {
 *       store: new MemoryStore(),
 *       secrets: envSecrets(),
 *       config: { BASE_URL: "https://<mivo-host>/api/v1" },
 *       drivers: [mivoDriver()],
 *       artifacts: [
 *         myLocalInputPlugin(),                           // 例如 studio://uploads/xxx → data:image/png;base64,...
 *         mivoArtifactPlugin({ secrets: envSecrets() }),  // data URL / 外部 URL / Mivo URL → 24 位 fileId；输出标准化/可选签名
 *         myCosArchivePlugin(),                           // 产物归档
 *       ],
 *     },
 *     capabilities,
 *   );
 *
 * 输入侧（resolveInput，仅对 driver === "x-mivo" 生效）：
 *   1. 裸 24 位 hex fileId → 原样透传；
 *   2. Mivo 相对路径（如 `/file/image/<24hex>`）或与 `ctx.config.BASE_URL` 同源的 URL → 直接提取 24 位 fileId（零网络开销，直接打通工作流上下游）；
 *   3. Base64 / URL-encoded Data URL → 解码后通过 `POST {BASE_URL}/file/` 上传并替换为 24 位 fileId；
 *   4. 外部 http(s):// URL（可关闭）→ 拉取字节后通过 `POST {BASE_URL}/file/` 上传并替换为 24 位 fileId；
 *   5. 自动适配 Mivo 特殊上传标记（`nano21_video=true`、`kling40_video=true`），并绝不触碰 `maskBase64` 或 YouTube/text 引用。
 *
 * 输出侧（materializeOutput，仅对 driver === "x-mivo" 生效）：
 *   - 完整覆盖 Mivo 全部产物结构：`images`、`modelFiles`、`videos`（`uri / download_uri / poster / last`）、
 *     `audios`（`uri / cover`）、`layerDecomposition.items[]`（`uri`）以及顶层 `downloadUrl` 等 URL 字段；
 *   - 支持相对路径（兼容 `/file/...` 与 `/api/v1/file/...` 去重拼接）及裸 24 位 fileId（如 3D `modelFiles` 按容器语义补全 `/file/model/{id}`）；
 *   - 对含 `uri` 的对象（VideoInfo / AudioInfo / 图层项）自动补充标准 `url` 别名，方便下游工作流统一提取；
 *   - 可选开启 `signOutputUrls: true` 调用 `GET {BASE_URL}/file/signUrl/{fileId}` 换取签名 URL（内置 TTL 缓存与并发去重，失败自动回退为完整 URL）。
 */
import type { ArtifactHookContext, ArtifactHooks, SecretProvider } from "@miragari/async-exec/core";
import { MIVO_DRIVER_NAME } from "./driver.js";

export interface MivoUploadInput {
  /** 原始输入值（data URL 或外部 http(s) URL） */
  source: string;
  /** 文件字节内容 */
  bytes: Uint8Array;
  /** 推断或解析出的 MIME 类型 */
  mimeType: string;
  /** 上传文件名（带扩展名） */
  fileName: string;
  /** 命中的入参字段名（如 images / video_clips / references） */
  field: string;
  /** 上传目标 Mivo Base URL（含 /api/v1，不含尾部斜杠） */
  baseUrl: string;
  /** Mivo /file/ 额外查询参数（如 { nano21_video: "true" }） */
  query?: Record<string, string>;
}

export interface MivoUploadedFile {
  fileId: string;
  apiUri?: string;
}

export interface MivoImageNormalizedInfo {
  stage: "input" | "output";
  capabilityId: string;
  field?: string;
  originalFileId: string;
  compactFileId: string;
  originalBytes: number;
  compactBytes: number;
  style: string;
}

export interface MivoArtifactPluginOptions {
  /**
   * 获取 `MIVO_API_KEY` 的密钥提供器（推荐与 Executor 共用同一个 `secrets`）。
   * 省略时按顺序尝试 `apiKey` 选项与 `process.env.MIVO_API_KEY`。
   */
  secrets?: SecretProvider;
  /** 可选直接提供 Mivo API Key（优先级低于自定义 uploadFile，高于环境变量） */
  apiKey?: string;
  /** 自定义 fetch 实现（测试或代理环境使用） */
  fetch?: typeof fetch;
  /**
   * 是否把外部 http(s):// URL（非 Mivo 同源 `/file/...`）自动拉取并上传为 Mivo fileId（默认 true）。
   * 设为 false 时外部 URL 原样透传，仅处理 Mivo 路径提取与 Data URL 上传。
   */
  uploadExternalUrls?: boolean;
  /**
   * 同一插件实例内是否缓存重复上传结果（默认 true），避免同一素材在多字段或重试时重复上传。
   */
  cacheUploads?: boolean;
  /**
   * 自定义文件上传钩子：提供后替代内置的 `POST {BASE_URL}/file/` 上传流程，
   * 返回 24 位 fileId 字符串或 `{ fileId }` 对象。
   */
  uploadFile?: (file: MivoUploadInput, ctx: ArtifactHookContext) => string | MivoUploadedFile | Promise<string | MivoUploadedFile>;
  /**
   * 是否在 materializeOutput 阶段对 Mivo 站内文件调用 `GET {BASE_URL}/file/signUrl/{fileId}` 换取签名 URL（默认 false）。
   * 开启时需可获取 MIVO_API_KEY；若同时提供 `resolveUrl`，以 `resolveUrl` 优先。
   */
  signOutputUrls?: boolean;
  /**
   * 签名 URL 本地缓存有效期（毫秒，默认 30 分钟；服务端签发有效期为 1 小时）。
   */
  signUrlTtlMs?: number;
  /**
   * 自定义把 Mivo 相对路径（如 `/file/image/{id}`）或文件 ID 转换为可访问 URL 的函数。
   * 缺省规则：相对路径与 `ctx.config.BASE_URL` 拼接（自动避免 `/api/v1` 重复）；裸 24 位 fileId 按媒体类别补全；已是 `http(s)://` 或 `data:` 则原样返回。
   */
  resolveUrl?: (raw: string, ctx: ArtifactHookContext) => string | Promise<string>;
  /**
   * 仅对图片生效：输入图片或图片产物超过该字节阈值时，自动向 Mivo 请求预览图（默认 1600px）
   * 并重新上传到 Mivo 获取轻量 fileId 作为后续输入，彻底避免上游模型图片超限拒单。
   * 默认 `6 * 1024 * 1024`（6MB）；设为 `0` 或 `Infinity` 可关闭。
   */
  maxInputImageBytes?: number;
  /**
   * 按能力 ID 覆写输入图片字节上限（例如 `tool.super-resolution` 上游硬限制 4.7MB，默认内置 4.3MB）。
   */
  capabilityMaxInputImageBytes?: Record<string, number>;
  /**
   * 超大图片向 Mivo `GET /file/signUrl/{fileId}?style=...` 请求预览图时优先使用的 style 参数。
   * 默认 `"resize,l_1600"`（长边 1600px，不放大），若不支持自动回退 `"resize,w_1600"`。
   */
  previewImageStyle?: string;
  /**
   * 是否对已有的 Mivo fileId / 站内路径 / 签名 URL 主动探测远端图片体积（先 `/file/meta/{id}`，回退 `GET` 签名图）。
   * 默认当显式传入 `maxInputImageBytes` 时为 `true`，否则仅对已获知体积的上传/缓存文件生效以保持零额外请求兼容。
   */
  checkRemoteImageSize?: boolean;
  /**
   * 是否在 `materializeOutput` 阶段对超限图片产物提前通过 Mivo 1600 预览图重新入库并绑定反向映射，
   * 让展示保留原图清晰度、而后续引用直接命中轻量 fileId。默认跟随 `checkRemoteImageSize`。
   */
  normalizeOversizedOutputImages?: boolean;
  /**
   * 可选：业务侧已知的 Mivo fileId 字节大小查询（例如从 `/ress/refer` 资产库获得的 `size`），零网络开销。
   */
  getKnownFileSize?: (fileId: string) => number | undefined;
  /**
   * 可选：当 Mivo 预览图仍超限或拉取失败时的兜底本地压缩回调（如浏览器端 Canvas 压 JPEG）。
   */
  compressOversizedImage?: (
    bytes: Uint8Array,
    mimeType: string,
    maxBytes: number,
  ) => Promise<{ bytes: Uint8Array; mimeType: string } | null>;
  /**
   * 可选：当超大图片经 Mivo 1600 预览图重新入库为轻量 fileId 时触发（用于日志或监控）。
   */
  onImageNormalized?: (info: MivoImageNormalizedInfo) => void;
  /** Token 提前刷新缓冲时间（毫秒，默认 60_000） */
  tokenRefreshBufferMs?: number;
  /** 上游未返回 expiresAt 时的默认缓存时长（毫秒，默认 25 分钟） */
  defaultTokenTtlMs?: number;
}

interface CachedValue {
  value: string;
  expiresAtMs: number;
}

interface CachedFileInfo {
  size: number;
  isImage: boolean;
}

type OutputMediaHint = "image" | "video" | "audio" | "model3d" | "generic";

export const DEFAULT_MIVO_MAX_INPUT_IMAGE_BYTES = 6 * 1024 * 1024;
export const DEFAULT_MIVO_PREVIEW_IMAGE_STYLE = "resize,l_1600";
const DEFAULT_CAPABILITY_MAX_INPUT_IMAGE_BYTES: Record<string, number> = {
  "tool.super-resolution": Math.floor(4.3 * 1024 * 1024),
};

const DEFAULT_TOKEN_REFRESH_BUFFER_MS = 60_000;
const DEFAULT_TOKEN_TTL_MS = 25 * 60_000;
const DEFAULT_SIGN_URL_TTL_MS = 30 * 60_000;

const FILE_ID_RE = /^[0-9a-fA-F]{24}$/;
const MIVO_FILE_PATH_RE =
  /(?:^|\/)file\/(?:(?:asset|image|video|audio|model|thumbnail|download|meta|signUrl)\/)?([0-9a-fA-F]{24})\/?$/;

const SINGLE_FILE_ID_FIELDS = new Set([
  "image",
  "imageUrl",
  "first_frame",
  "last_frame",
  "firstFrame",
  "lastFrame",
  "style_image",
  "texture_image",
  "inpaintMaskFileId",
]);

const ARRAY_FILE_ID_FIELDS = new Set([
  "images",
  "video_clips",
  "audio_clips",
  "middle_frames",
  "preciseReferenceImages",
  "texture_images",
  "model_files",
]);

const IMAGE_ARRAY_FILE_ID_FIELDS = new Set([
  "images",
  "middle_frames",
  "preciseReferenceImages",
  "texture_images",
]);

function isImageMediaField(field: string, refType?: string): boolean {
  if (refType !== undefined) {
    return refType === "image";
  }
  return SINGLE_FILE_ID_FIELDS.has(field) || IMAGE_ARRAY_FILE_ID_FIELDS.has(field);
}

function extractMetaSizeAndMime(parsed: unknown): { size?: number; mimeType?: string } {
  const candidates: Record<string, unknown>[] = [];
  if (isPlainObject(parsed)) {
    candidates.push(parsed);
    if (isPlainObject(parsed.data)) candidates.push(parsed.data);
    if (isPlainObject(parsed.meta)) candidates.push(parsed.meta);
    if (isPlainObject(parsed.file)) candidates.push(parsed.file);
  }
  let size: number | undefined;
  let mimeType: string | undefined;
  for (const obj of candidates) {
    if (size === undefined) {
      const rawSize = obj.size ?? obj.length ?? obj.fileSize ?? obj.file_size ?? obj.bytes;
      if (typeof rawSize === "number" && Number.isFinite(rawSize) && rawSize > 0) {
        size = rawSize;
      } else if (typeof rawSize === "string" && /^\d+$/.test(rawSize.trim())) {
        const n = Number(rawSize.trim());
        if (Number.isFinite(n) && n > 0) size = n;
      }
    }
    if (mimeType === undefined) {
      const rawMime = obj.contentType ?? obj.content_type ?? obj.mimeType ?? obj.mime_type;
      if (typeof rawMime === "string" && rawMime.trim()) {
        mimeType = rawMime.split(";")[0]!.trim().toLowerCase();
      }
    }
  }
  return { size, mimeType };
}

const MEDIA_ARRAY_HINTS: Record<string, OutputMediaHint> = {
  images: "image",
  modelFiles: "model3d",
  model_files: "model3d",
  videos: "video",
  audios: "audio",
};

const MEDIA_URL_KEYS = new Set([
  "url",
  "uri",
  "downloadUrl",
  "download_url",
  "download_uri",
  "poster",
  "last",
  "cover",
  "video_url",
  "audio_url",
  "image_url",
  "model_url",
]);

const EXT_BY_MIME: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/bmp": ".bmp",
  "image/heic": ".heic",
  "image/heif": ".heif",
  "image/svg+xml": ".svg",
  "video/mp4": ".mp4",
  "video/quicktime": ".mov",
  "video/webm": ".webm",
  "video/x-msvideo": ".avi",
  "video/x-matroska": ".mkv",
  "video/x-flv": ".flv",
  "video/mpeg": ".mpeg",
  "video/x-ms-wmv": ".wmv",
  "video/3gpp": ".3gp",
  "audio/mpeg": ".mp3",
  "audio/mp3": ".mp3",
  "audio/wav": ".wav",
  "audio/x-wav": ".wav",
  "audio/ogg": ".ogg",
  "audio/mp4": ".m4a",
  "audio/aac": ".aac",
  "application/pdf": ".pdf",
  "text/plain": ".txt",
  "model/gltf-binary": ".glb",
  "model/gltf+json": ".gltf",
  "model/obj": ".obj",
  "application/octet-stream": ".bin",
};

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".avi": "video/x-msvideo",
  ".mkv": "video/x-matroska",
  ".flv": "video/x-flv",
  ".mpeg": "video/mpeg",
  ".mpg": "video/mpeg",
  ".wmv": "video/x-ms-wmv",
  ".3gp": "video/3gpp",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".obj": "model/obj",
};

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function normalizeBaseUrl(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().replace(/\/+$/, "") : "";
}

function getOriginSafe(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * 从裸 ID、Mivo 相对路径（如 `/file/image/<24hex>`）或与 `baseUrl` 同源的 URL 中提取 24 位 Mivo fileId。
 * 非 Mivo 引用（例如第三方公网 URL、Data URL、普通文本）返回 `null`。
 */
export function extractMivoFileId(raw: string, baseUrl?: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (FILE_ID_RE.test(trimmed)) return trimmed;

  if (/^https?:\/\//i.test(trimmed)) {
    const baseOrigin = baseUrl ? getOriginSafe(baseUrl) : null;
    if (!baseOrigin) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.origin !== baseOrigin) return null;
      const match = MIVO_FILE_PATH_RE.exec(decodeURIComponent(parsed.pathname));
      return match ? match[1]! : null;
    } catch {
      return null;
    }
  }

  if (trimmed.startsWith("/") || trimmed.startsWith("file/")) {
    const pathOnly = trimmed.split(/[?#]/, 1)[0] ?? "";
    try {
      const match = MIVO_FILE_PATH_RE.exec(decodeURIComponent(pathOnly));
      return match ? match[1]! : null;
    } catch {
      const match = MIVO_FILE_PATH_RE.exec(pathOnly);
      return match ? match[1]! : null;
    }
  }

  return null;
}

function decodeBase64(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, "");
  if (typeof globalThis.atob === "function") {
    const bin = globalThis.atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }
  const Buf = (globalThis as { Buffer?: { from(s: string, enc: string): Uint8Array } }).Buffer;
  if (Buf) {
    return new Uint8Array(Buf.from(clean, "base64"));
  }
  throw new Error("Current runtime does not support base64 decoding");
}

function parseDataUrl(dataUrl: string): { bytes: Uint8Array; mimeType: string; fileName: string } {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx < 0) {
    throw new Error("Invalid data URL: missing comma separator");
  }
  const meta = dataUrl.slice("data:".length, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const parts = meta.split(";").map((s) => s.trim()).filter(Boolean);
  const isBase64 = parts.some((p) => p.toLowerCase() === "base64");
  const rawMime = parts.find((p) => p.includes("/"))?.toLowerCase() || "application/octet-stream";
  const bytes = isBase64
    ? decodeBase64(payload)
    : new TextEncoder().encode(decodeURIComponent(payload));
  const ext = EXT_BY_MIME[rawMime] ?? ".bin";
  return { bytes, mimeType: rawMime, fileName: `upload${ext}` };
}

function inferFileNameAndMimeFromUrl(
  urlStr: string,
  contentTypeHeader: string | null,
  fallbackField: string,
): { fileName: string; mimeType: string } {
  const headerMime = contentTypeHeader?.split(";")[0]?.trim().toLowerCase() || "";
  let baseName = "";
  try {
    const u = new URL(urlStr);
    const seg = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() ?? "");
    if (seg && !seg.includes("..")) {
      baseName = seg;
    }
  } catch {
    // ignore
  }
  const dotIdx = baseName.lastIndexOf(".");
  const extFromUrl = dotIdx > 0 ? baseName.slice(dotIdx).toLowerCase() : "";
  const mimeFromExt = extFromUrl ? MIME_BY_EXT[extFromUrl] : undefined;

  let mimeType =
    headerMime && headerMime !== "application/octet-stream"
      ? headerMime
      : mimeFromExt || headerMime || "";
  if (!mimeType) {
    if (fallbackField === "video_clips") mimeType = "video/mp4";
    else if (fallbackField === "audio_clips") mimeType = "audio/mpeg";
    else if (fallbackField === "model_files") mimeType = "model/gltf-binary";
    else mimeType = "application/octet-stream";
  }

  const ext = extFromUrl || EXT_BY_MIME[mimeType] || ".bin";
  const fileName = baseName ? (extFromUrl ? baseName : `${baseName}${ext}`) : `upload${ext}`;
  return { fileName, mimeType };
}

function computeUploadQuery(
  capabilityId: string,
  field: string,
  mimeType: string,
  refType?: string,
): Record<string, string> | undefined {
  const isVideo = mimeType.startsWith("video/") || refType === "video" || field === "video_clips";
  if (capabilityId === "image.nano-banana" && isVideo) {
    return { nano21_video: "true" };
  }
  if (capabilityId === "video.kling-4.0" && isVideo) {
    return { kling40_video: "true" };
  }
  return undefined;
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

function extractUploadedFileId(body: unknown): string | null {
  const first = Array.isArray(body) ? body[0] : body;
  if (!isPlainObject(first)) return null;
  const candidate = first.object_id ?? first._id ?? first.id ?? first.fileId;
  return typeof candidate === "string" && candidate.trim() ? candidate.trim() : null;
}

function joinBaseAndPath(baseUrl: string, relPath: string): string {
  try {
    const parsed = new URL(baseUrl);
    const basePath = parsed.pathname.replace(/\/+$/, "");
    if (basePath && (relPath === basePath || relPath.startsWith(`${basePath}/`))) {
      return `${parsed.origin}${relPath}`;
    }
  } catch {
    // ignore and fall back to simple concat
  }
  return `${baseUrl}${relPath}`;
}

function bareFileIdPath(fileId: string, hint: OutputMediaHint): string {
  if (hint === "model3d") return `/file/model/${fileId}`;
  if (hint === "image") return `/file/image/${fileId}`;
  return `/file/download/${fileId}`;
}

function defaultResolveUrl(raw: string, ctx: ArtifactHookContext, hint: OutputMediaHint): string {
  const trimmed = raw.trim();
  if (!trimmed || /^https?:\/\/|^data:/i.test(trimmed)) return raw;
  const baseUrl = normalizeBaseUrl(ctx.config.BASE_URL);
  if (!baseUrl) return raw;
  if (trimmed.startsWith("/")) {
    return joinBaseAndPath(baseUrl, trimmed);
  }
  if (FILE_ID_RE.test(trimmed)) {
    return joinBaseAndPath(baseUrl, bareFileIdPath(trimmed, hint));
  }
  return raw;
}

async function normalizeMediaValue(
  val: unknown,
  ctx: ArtifactHookContext,
  hint: OutputMediaHint,
  resolveUrl: (raw: string, ctx: ArtifactHookContext, hint: OutputMediaHint) => string | Promise<string>,
): Promise<unknown> {
  if (typeof val === "string") {
    return resolveUrl(val, ctx, hint);
  }
  if (Array.isArray(val)) {
    return Promise.all(val.map((item) => normalizeMediaValue(item, ctx, hint, resolveUrl)));
  }
  if (isPlainObject(val)) {
    const out: Record<string, unknown> = { ...val };
    for (const key of Object.keys(out)) {
      if (MEDIA_URL_KEYS.has(key) && typeof out[key] === "string") {
        const fieldHint: OutputMediaHint =
          key === "poster" || key === "last" || key === "cover" || key === "image_url"
            ? "image"
            : key === "model_url"
              ? "model3d"
              : key === "video_url"
                ? "video"
                : key === "audio_url"
                  ? "audio"
                  : hint;
        out[key] = await resolveUrl(out[key] as string, ctx, fieldHint);
      } else if (key in MEDIA_ARRAY_HINTS) {
        out[key] = await normalizeMediaValue(out[key], ctx, MEDIA_ARRAY_HINTS[key]!, resolveUrl);
      }
    }
    // Mivo VideoInfo / AudioInfo / layerDecomposition 项使用 uri，补充标准 url 别名便于下游工作流直接提取
    if (typeof out.uri === "string" && out.uri.trim() && (typeof out.url !== "string" || !out.url.trim())) {
      out.url = out.uri;
    }
    return out;
  }
  return val;
}

/**
 * 创建可选的 Mivo 双向素材管道插件（同时支持输入侧 `resolveInput` 与输出侧 `materializeOutput`）：
 * - 仅对 `ctx.driver === "x-mivo"` 生效，其他驱动的输入/输出原样透传；
 * - 输入侧：自动把 Mivo 路径/URL 提取为 24 位 fileId，并把 Data URL / 外部 URL 上传到 `POST {BASE_URL}/file/` 换取 fileId；
 * - 输出侧：规范化 `images` / `modelFiles` / `videos` / `audios` / `layerDecomposition` / `downloadUrl` 中的相对路径与裸 fileId，并可选开启 `signOutputUrls` 换签名 URL。
 */
export function mivoArtifactPlugin(opts: MivoArtifactPluginOptions = {}): ArtifactHooks {
  const getFetch = (): typeof fetch => opts.fetch ?? globalThis.fetch;
  const uploadExternalUrls = opts.uploadExternalUrls ?? true;
  const cacheUploads = opts.cacheUploads ?? true;
  const signOutputUrls = opts.signOutputUrls ?? false;
  const signUrlTtlMs = opts.signUrlTtlMs ?? DEFAULT_SIGN_URL_TTL_MS;
  const refreshBufferMs = opts.tokenRefreshBufferMs ?? DEFAULT_TOKEN_REFRESH_BUFFER_MS;
  const defaultTokenTtlMs = opts.defaultTokenTtlMs ?? DEFAULT_TOKEN_TTL_MS;
  const maxInputImageBytes = opts.maxInputImageBytes ?? DEFAULT_MIVO_MAX_INPUT_IMAGE_BYTES;
  const capabilityMaxInputImageBytes: Record<string, number> = {
    ...DEFAULT_CAPABILITY_MAX_INPUT_IMAGE_BYTES,
    ...(opts.capabilityMaxInputImageBytes ?? {}),
  };
  const previewImageStyle = opts.previewImageStyle?.trim() || DEFAULT_MIVO_PREVIEW_IMAGE_STYLE;
  const checkRemoteImageSize = opts.checkRemoteImageSize ?? opts.maxInputImageBytes !== undefined;
  const normalizeOversizedOutputImages = opts.normalizeOversizedOutputImages ?? checkRemoteImageSize;

  const tokenCache = new Map<string, CachedValue>();
  const tokenInflight = new Map<string, Promise<string>>();
  const uploadCache = new Map<string, string>();
  const uploadInflight = new Map<string, Promise<string>>();
  const signCache = new Map<string, CachedValue>();
  const signInflight = new Map<string, Promise<string | null>>();
  /** 反向索引 `${baseUrl}\0${signedUrl} → fileId`，多步工作流中直接复用上一步 Mivo 产物的 fileId，零下载零重传 */
  const signedUrlToFileId = new Map<string, string>();
  /** 已知 Mivo 文件体积/类型缓存 `${baseUrl}\0${fileId} → { size, isImage }` */
  const fileInfoCache = new Map<string, CachedFileInfo>();
  const fileInfoInflight = new Map<string, Promise<CachedFileInfo | null>>();
  /** 超大图片已通过 Mivo 1600 预览图重新入库的映射 `${baseUrl}\0${fileId}\0${maxBytes} → compactFileId` */
  const compactImageCache = new Map<string, string>();
  const compactImageInflight = new Map<string, Promise<string>>();
  /** 若服务端未开放 `/file/meta/{id}`（返回 404/405/501），按 baseUrl 记住避免重复请求 */
  const metaEndpointUnsupported = new Set<string>();
  const MAX_REVERSE_SIGN_ENTRIES = 500;

  function resolveMaxImageBytes(capabilityId: string): number {
    if (maxInputImageBytes <= 0 || !Number.isFinite(maxInputImageBytes)) return 0;
    const capLimit = capabilityMaxInputImageBytes[capabilityId];
    if (typeof capLimit === "number" && capLimit > 0 && Number.isFinite(capLimit)) {
      return Math.min(maxInputImageBytes, capLimit);
    }
    return maxInputImageBytes;
  }

  function rememberSignedUrl(baseUrl: string, signedUrl: string, fileId: string): void {
    const revKey = `${baseUrl}\0${signedUrl}`;
    if (signedUrlToFileId.has(revKey)) {
      signedUrlToFileId.delete(revKey);
    } else if (signedUrlToFileId.size >= MAX_REVERSE_SIGN_ENTRIES) {
      const oldest = signedUrlToFileId.keys().next().value;
      if (oldest !== undefined) signedUrlToFileId.delete(oldest);
    }
    signedUrlToFileId.set(revKey, fileId);
  }

  function rememberFileInfo(baseUrl: string, fileId: string, info: CachedFileInfo): void {
    const key = `${baseUrl}\0${fileId}`;
    if (fileInfoCache.size >= MAX_REVERSE_SIGN_ENTRIES && !fileInfoCache.has(key)) {
      const oldest = fileInfoCache.keys().next().value;
      if (oldest !== undefined) fileInfoCache.delete(oldest);
    }
    fileInfoCache.set(key, info);
  }

  async function resolveApiKey(): Promise<string | undefined> {
    if (opts.secrets) {
      const s = await opts.secrets("MIVO_API_KEY");
      if (typeof s === "string" && s.trim()) return s.trim();
    }
    if (typeof opts.apiKey === "string" && opts.apiKey.trim()) {
      return opts.apiKey.trim();
    }
    const envVal = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.MIVO_API_KEY;
    return typeof envVal === "string" && envVal.trim() ? envVal.trim() : undefined;
  }

  async function getSessionToken(baseUrl: string, signal?: AbortSignal, forceRefresh = false): Promise<string> {
    const apiKey = await resolveApiKey();
    if (!apiKey) {
      throw new Error(
        "mivoArtifactPlugin 需要 MIVO_API_KEY 才能上传文件或签名输出 URL；请传入 secrets / apiKey 选项，或设置环境变量 MIVO_API_KEY，或提供自定义 uploadFile 回调。",
      );
    }
    const cacheKey = `${baseUrl}\0${apiKey}`;
    const nowMs = Date.now();
    if (!forceRefresh) {
      const cached = tokenCache.get(cacheKey);
      if (cached && cached.expiresAtMs - refreshBufferMs > nowMs) {
        return cached.value;
      }
      const pending = tokenInflight.get(cacheKey);
      if (pending) return pending;
    }

    const req = (async () => {
      const res = await getFetch()(`${baseUrl}/state/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ apiKey }),
        ...(signal ? { signal } : {}),
      });
      const text = await res.text();
      if (!res.ok) {
        throw new Error(`Mivo 鉴权换取 token 失败（HTTP ${res.status}）: ${text.slice(0, 200)}`);
      }
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        throw new Error("Mivo /state/token 返回了非 JSON 响应");
      }
      const token = parsed.session ?? parsed.access_token ?? parsed.token;
      if (typeof token !== "string" || !token) {
        throw new Error("Mivo /state/token 响应中缺少 session 字段");
      }
      tokenCache.set(cacheKey, {
        value: token,
        expiresAtMs: parseExpiresAtMs(parsed.expiresAt ?? parsed.expires_at, Date.now(), defaultTokenTtlMs),
      });
      return token;
    })();

    tokenInflight.set(cacheKey, req);
    try {
      return await req;
    } finally {
      if (tokenInflight.get(cacheKey) === req) {
        tokenInflight.delete(cacheKey);
      }
    }
  }

  async function signFileId(
    baseUrl: string,
    fileId: string,
    signal?: AbortSignal,
    style?: string,
  ): Promise<string | null> {
    const cleanStyle = style?.trim() || "";
    const cacheKey = `${baseUrl}\0${fileId}\0${cleanStyle}`;
    const nowMs = Date.now();
    const cached = signCache.get(cacheKey);
    if (cached && cached.expiresAtMs > nowMs) {
      return cached.value;
    }
    const inflight = signInflight.get(cacheKey);
    if (inflight) return inflight;

    const req = (async (): Promise<string | null> => {
      const doSign = async (forceRefresh: boolean): Promise<Response> => {
        const token = await getSessionToken(baseUrl, signal, forceRefresh);
        const query = cleanStyle ? `?style=${encodeURIComponent(cleanStyle)}` : "";
        return getFetch()(`${baseUrl}/file/signUrl/${encodeURIComponent(fileId)}${query}`, {
          method: "GET",
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json, text/plain" },
          ...(signal ? { signal } : {}),
        });
      };
      let res = await doSign(false);
      if (res.status === 401) {
        res = await doSign(true);
      }
      if (!res.ok) return null;
      const text = (await res.text()).trim();
      let signed: string | null = null;
      try {
        const parsed = JSON.parse(text) as unknown;
        if (typeof parsed === "string" && parsed.trim()) signed = parsed.trim();
        else if (isPlainObject(parsed)) {
          const candidate = parsed.url ?? parsed.signedUrl ?? parsed.signed_url ?? parsed.data;
          if (typeof candidate === "string" && candidate.trim()) signed = candidate.trim();
        }
      } catch {
        if (/^(?:https?:)?\/\//i.test(text)) signed = text;
      }
      // Mivo /file/signUrl 默认走 parse_url_protocol(url, None) 返回协议相对地址 `//oss-...`，补全为 https://
      if (signed?.startsWith("//")) {
        signed = `https:${signed}`;
      }
      if (signed) {
        if (!cleanStyle) {
          rememberSignedUrl(baseUrl, signed, fileId);
        }
        if (signUrlTtlMs > 0) {
          signCache.set(cacheKey, { value: signed, expiresAtMs: Date.now() + signUrlTtlMs });
        }
      }
      return signed;
    })();

    signInflight.set(cacheKey, req);
    try {
      return await req;
    } finally {
      if (signInflight.get(cacheKey) === req) {
        signInflight.delete(cacheKey);
      }
    }
  }

  /**
   * 探测 Mivo 站内图片文件的字节大小与类型（零 HEAD 请求，兼容阿里云 OSS CORS 限制）：
   * 1. 优先命中内存缓存或宿主提供的 `getKnownFileSize`（零网络开销）；
   * 2. 允许远端探测时优先调用同源 `GET {BASE_URL}/file/meta/{fileId}`；
   * 3. 若 meta 不可用，回退到 `GET` 签名图（优先读 `content-length` 后取消流，浏览器 CORS 下读 `arrayBuffer().byteLength`）。
   */
  async function probeMivoImageFile(
    baseUrl: string,
    fileId: string,
    knownSignedUrl: string | undefined,
    signal: AbortSignal | undefined,
    allowRemoteProbe: boolean,
  ): Promise<CachedFileInfo | null> {
    const cacheKey = `${baseUrl}\0${fileId}`;
    const cached = fileInfoCache.get(cacheKey);
    if (cached) return cached;

    const hostSize = opts.getKnownFileSize?.(fileId);
    if (typeof hostSize === "number" && Number.isFinite(hostSize) && hostSize > 0) {
      const info: CachedFileInfo = { size: hostSize, isImage: true };
      rememberFileInfo(baseUrl, fileId, info);
      return info;
    }

    if (!allowRemoteProbe) return null;

    const inflight = fileInfoInflight.get(cacheKey);
    if (inflight) return inflight;

    const req = (async (): Promise<CachedFileInfo | null> => {
      try {
        if (!metaEndpointUnsupported.has(baseUrl)) {
          const doMeta = async (forceRefresh: boolean): Promise<Response> => {
            const token = await getSessionToken(baseUrl, signal, forceRefresh);
            return getFetch()(`${baseUrl}/file/meta/${encodeURIComponent(fileId)}`, {
              method: "GET",
              headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
              ...(signal ? { signal } : {}),
            });
          };
          let metaRes = await doMeta(false);
          if (metaRes.status === 401) {
            metaRes = await doMeta(true);
          }
          if (metaRes.status === 404 || metaRes.status === 405 || metaRes.status === 501) {
            metaEndpointUnsupported.add(baseUrl);
          } else if (metaRes.ok) {
            try {
              const parsed = JSON.parse(await metaRes.text()) as unknown;
              const { size, mimeType } = extractMetaSizeAndMime(parsed);
              const isImage = !mimeType || mimeType.startsWith("image/");
              if (!isImage) {
                const info: CachedFileInfo = { size: size ?? 0, isImage: false };
                rememberFileInfo(baseUrl, fileId, info);
                return info;
              }
              if (size !== undefined) {
                const info: CachedFileInfo = { size, isImage: true };
                rememberFileInfo(baseUrl, fileId, info);
                return info;
              }
            } catch {
              // ignore non-JSON meta response and fall back to GET
            }
          }
        }

        const signedUrl = knownSignedUrl || (await signFileId(baseUrl, fileId, signal));
        if (!signedUrl) return null;

        const res = await getFetch()(signedUrl, {
          method: "GET",
          cache: "no-store",
          ...(signal ? { signal } : {}),
        });
        if (!res.ok) return null;

        const contentType = res.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
        if (contentType && !contentType.startsWith("image/")) {
          void res.body?.cancel?.().catch(() => {});
          const info: CachedFileInfo = { size: 0, isImage: false };
          rememberFileInfo(baseUrl, fileId, info);
          return info;
        }

        const contentLengthHeader = res.headers.get("content-length");
        if (contentLengthHeader && /^\d+$/.test(contentLengthHeader.trim())) {
          const len = Number(contentLengthHeader.trim());
          if (Number.isFinite(len) && len > 0) {
            void res.body?.cancel?.().catch(() => {});
            const info: CachedFileInfo = { size: len, isImage: true };
            rememberFileInfo(baseUrl, fileId, info);
            return info;
          }
        }

        const arr = await res.arrayBuffer();
        const info: CachedFileInfo = { size: arr.byteLength, isImage: true };
        rememberFileInfo(baseUrl, fileId, info);
        return info;
      } catch {
        return null;
      }
    })();

    fileInfoInflight.set(cacheKey, req);
    try {
      return await req;
    } finally {
      if (fileInfoInflight.get(cacheKey) === req) {
        fileInfoInflight.delete(cacheKey);
      }
    }
  }

  /**
   * 当 Mivo 站内图片超过阈值（默认 6MB）时：
   * 1. 通过 Mivo `GET /file/signUrl/{fileId}?style=resize,l_1600`（回退 `resize,w_1600`）拉取 1600 预览图；
   * 2. 若 1600 原格式预览图仍超限（如高噪无损 PNG），进一步尝试 `format,jpg/quality,q_90` 或宿主兜底压缩；
   * 3. 将轻量预览图重新上传到 Mivo `POST /file/` 获取新的 24 位 `fileId` 并缓存复用。
   */
  async function compactOversizedMivoImage(
    baseUrl: string,
    fileId: string,
    originalBytes: number,
    maxBytes: number,
    meta: { stage: "input" | "output"; field?: string },
    ctx: ArtifactHookContext,
  ): Promise<string> {
    const cacheKey = `${baseUrl}\0${fileId}\0${maxBytes}`;
    const hit = compactImageCache.get(cacheKey);
    if (hit) return hit;
    const inflight = compactImageInflight.get(cacheKey);
    if (inflight) return inflight;

    const work = (async (): Promise<string> => {
      try {
        const primaryStyles = Array.from(new Set([previewImageStyle, "resize,w_1600"]));
        const secondaryStyles = Array.from(
          new Set([
            `${previewImageStyle}/format,jpg/quality,q_90`,
            "resize,w_1600/format,jpg/quality,q_90",
          ]),
        );

        interface PreviewCandidate {
          bytes: Uint8Array;
          mimeType: string;
          fileName: string;
          url: string;
          style: string;
        }
        let bestPreview: PreviewCandidate | null = null;

        const fetchPreviewByStyle = async (style: string): Promise<PreviewCandidate | null> => {
          const previewUrl = await signFileId(baseUrl, fileId, ctx.signal, style);
          if (!previewUrl) return null;
          const res = await getFetch()(previewUrl, {
            method: "GET",
            cache: "no-store",
            ...(ctx.signal ? { signal: ctx.signal } : {}),
          });
          if (!res.ok) return null;
          const headerMime = res.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
          if (headerMime && !headerMime.startsWith("image/") && headerMime !== "application/octet-stream") {
            return null;
          }
          const arr = await res.arrayBuffer();
          const bytes = new Uint8Array(arr);
          if (bytes.byteLength === 0) return null;
          const inferred = inferFileNameAndMimeFromUrl(previewUrl, res.headers.get("content-type"), meta.field ?? "images");
          const mimeType = style.includes("format,jpg")
            ? "image/jpeg"
            : inferred.mimeType.startsWith("image/")
              ? inferred.mimeType
              : "image/jpeg";
          const ext = EXT_BY_MIME[mimeType] ?? ".jpg";
          const fileName = `preview-1600-${fileId.slice(-8)}${ext}`;
          return { bytes, mimeType, fileName, url: previewUrl, style };
        };

        for (const style of primaryStyles) {
          const candidate = await fetchPreviewByStyle(style);
          if (candidate) {
            bestPreview = candidate;
            break;
          }
        }

        if (!bestPreview || bestPreview.bytes.byteLength > maxBytes) {
          for (const style of secondaryStyles) {
            const candidate = await fetchPreviewByStyle(style);
            if (candidate) {
              if (!bestPreview || candidate.bytes.byteLength < bestPreview.bytes.byteLength) {
                bestPreview = candidate;
              }
              if (bestPreview.bytes.byteLength <= maxBytes) break;
            }
          }
        }

        if (bestPreview && bestPreview.bytes.byteLength > maxBytes && opts.compressOversizedImage) {
          const compressed = await opts.compressOversizedImage(bestPreview.bytes, bestPreview.mimeType, maxBytes);
          if (compressed && compressed.bytes.byteLength > 0 && compressed.bytes.byteLength < bestPreview.bytes.byteLength) {
            const ext = EXT_BY_MIME[compressed.mimeType] ?? ".jpg";
            bestPreview = {
              bytes: compressed.bytes,
              mimeType: compressed.mimeType,
              fileName: `preview-1600-${fileId.slice(-8)}${ext}`,
              url: bestPreview.url,
              style: `${bestPreview.style}+compress`,
            };
          }
        }

        if (!bestPreview) {
          return fileId;
        }
        if (bestPreview.bytes.byteLength >= originalBytes && bestPreview.bytes.byteLength > maxBytes) {
          return fileId;
        }

        const compactFileId = await uploadToMivo(
          {
            source: bestPreview.url,
            bytes: bestPreview.bytes,
            mimeType: bestPreview.mimeType,
            fileName: bestPreview.fileName,
            field: meta.field ?? "images",
            baseUrl,
          },
          ctx,
        );

        rememberFileInfo(baseUrl, compactFileId, {
          size: bestPreview.bytes.byteLength,
          isImage: true,
        });
        compactImageCache.set(cacheKey, compactFileId);
        if (maxInputImageBytes > 0 && bestPreview.bytes.byteLength <= maxInputImageBytes) {
          compactImageCache.set(`${baseUrl}\0${fileId}\0${maxInputImageBytes}`, compactFileId);
        }
        opts.onImageNormalized?.({
          stage: meta.stage,
          capabilityId: ctx.capabilityId,
          ...(meta.field ? { field: meta.field } : {}),
          originalFileId: fileId,
          compactFileId,
          originalBytes,
          compactBytes: bestPreview.bytes.byteLength,
          style: bestPreview.style,
        });
        return compactFileId;
      } catch {
        return fileId;
      }
    })();

    compactImageInflight.set(cacheKey, work);
    try {
      return await work;
    } finally {
      if (compactImageInflight.get(cacheKey) === work) {
        compactImageInflight.delete(cacheKey);
      }
    }
  }

  async function ensureMivoImageWithinLimit(
    baseUrl: string,
    fileId: string,
    knownSignedUrl: string | undefined,
    maxBytes: number,
    field: string,
    ctx: ArtifactHookContext,
  ): Promise<string> {
    if (!baseUrl || maxBytes <= 0) return fileId;
    const directHit = compactImageCache.get(`${baseUrl}\0${fileId}\0${maxBytes}`);
    if (directHit) return directHit;

    // 若之前已为默认 6MB 阈值生成过轻量 fileId，且其体积已满足当前能力上限，直接复用
    if (maxInputImageBytes > 0 && maxInputImageBytes !== maxBytes) {
      const defaultCompactId = compactImageCache.get(`${baseUrl}\0${fileId}\0${maxInputImageBytes}`);
      if (defaultCompactId) {
        const compactInfo = fileInfoCache.get(`${baseUrl}\0${defaultCompactId}`);
        if (compactInfo && compactInfo.size <= maxBytes) {
          compactImageCache.set(`${baseUrl}\0${fileId}\0${maxBytes}`, defaultCompactId);
          return defaultCompactId;
        }
      }
    }

    const info = await probeMivoImageFile(baseUrl, fileId, knownSignedUrl, ctx.signal, checkRemoteImageSize);
    if (!info || !info.isImage || info.size <= maxBytes) {
      return fileId;
    }
    return compactOversizedMivoImage(baseUrl, fileId, info.size, maxBytes, { stage: "input", field }, ctx);
  }

  async function uploadToMivo(input: MivoUploadInput, ctx: ArtifactHookContext): Promise<string> {
    if (opts.uploadFile) {
      const res = await opts.uploadFile(input, ctx);
      const id = typeof res === "string" ? res.trim() : res.fileId.trim();
      if (!id) throw new Error("Custom uploadFile returned an empty fileId");
      return id;
    }

    const doUpload = async (forceRefresh: boolean): Promise<Response> => {
      const token = await getSessionToken(input.baseUrl, ctx.signal, forceRefresh);
      const form = new FormData();
      const copy = new Uint8Array(input.bytes.byteLength);
      copy.set(input.bytes);
      const blob = new Blob([copy], { type: input.mimeType });
      form.append("file", blob, input.fileName);

      const qs = input.query ? new URLSearchParams(input.query).toString() : "";
      const url = `${input.baseUrl}/file/${qs ? `?${qs}` : ""}`;
      return getFetch()(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
        ...(ctx.signal ? { signal: ctx.signal } : {}),
      });
    };

    let res = await doUpload(false);
    if (res.status === 401) {
      res = await doUpload(true);
    }
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Mivo 文件上传失败（HTTP ${res.status}）: ${text.slice(0, 240)}`);
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`Mivo /file/ 返回了非 JSON 响应: ${text.slice(0, 200)}`);
    }
    const fileId = extractUploadedFileId(parsed);
    if (!fileId) {
      throw new Error(`Mivo /file/ 响应中未找到 object_id/_id: ${text.slice(0, 200)}`);
    }
    return fileId;
  }

  async function resolveSingleMediaRef(
    raw: string,
    field: string,
    ctx: ArtifactHookContext,
    refType?: string,
  ): Promise<string> {
    const trimmed = raw.trim();
    if (!trimmed) return raw;

    const baseUrl = normalizeBaseUrl(ctx.config.BASE_URL);
    const isImageField = isImageMediaField(field, refType);
    const maxBytes = isImageField ? resolveMaxImageBytes(ctx.capabilityId) : 0;

    const existingId = extractMivoFileId(trimmed, baseUrl || undefined);
    if (existingId) {
      if (isImageField && maxBytes > 0 && baseUrl) {
        return ensureMivoImageWithinLimit(baseUrl, existingId, undefined, maxBytes, field, ctx);
      }
      return existingId;
    }
    // 若该 URL 正是本插件此前为 Mivo 产物签发的外链，直接还原原始/轻量 fileId（零下载、零重复上传、规避浏览器 CORS 缓存冲突）
    const knownSignedId = baseUrl ? signedUrlToFileId.get(`${baseUrl}\0${trimmed}`) : undefined;
    if (knownSignedId) {
      if (isImageField && maxBytes > 0 && baseUrl) {
        return ensureMivoImageWithinLimit(baseUrl, knownSignedId, trimmed, maxBytes, field, ctx);
      }
      return knownSignedId;
    }

    const isDataUrl = /^data:/i.test(trimmed);
    const isHttpUrl = /^https?:\/\//i.test(trimmed);
    if (!isDataUrl && !(isHttpUrl && uploadExternalUrls)) {
      return raw;
    }

    if (!baseUrl) {
      throw new Error(`mivoArtifactPlugin 无法上传字段 "${field}"：缺少 ctx.config.BASE_URL`);
    }

    const cacheKey = `${baseUrl}\0${ctx.capabilityId}\0${field}\0${refType ?? ""}\0${maxBytes}\0${trimmed}`;
    if (cacheUploads) {
      const hit = uploadCache.get(cacheKey);
      if (hit) return hit;
      const inflight = uploadInflight.get(cacheKey);
      if (inflight) return inflight;
    }

    const work = (async () => {
      let bytes: Uint8Array;
      let mimeType: string;
      let fileName: string;

      if (isDataUrl) {
        const parsed = parseDataUrl(trimmed);
        bytes = parsed.bytes;
        mimeType = parsed.mimeType;
        fileName = parsed.fileName;
      } else {
        const res = await getFetch()(trimmed, {
          method: "GET",
          cache: "no-store",
          ...(ctx.signal ? { signal: ctx.signal } : {}),
        });
        if (!res.ok) {
          throw new Error(`拉取外部素材失败（HTTP ${res.status}）: ${trimmed}`);
        }
        const arr = await res.arrayBuffer();
        bytes = new Uint8Array(arr);
        const inferred = inferFileNameAndMimeFromUrl(trimmed, res.headers.get("content-type"), field);
        mimeType = inferred.mimeType;
        fileName = inferred.fileName;
      }

      const query = computeUploadQuery(ctx.capabilityId, field, mimeType, refType);
      const isImageBytes = isImageField && mimeType.startsWith("image/");

      let fileId: string;
      try {
        fileId = await uploadToMivo(
          { source: trimmed, bytes, mimeType, fileName, field, baseUrl, ...(query ? { query } : {}) },
          ctx,
        );
      } catch (uploadErr) {
        if (isImageBytes && maxBytes > 0 && bytes.byteLength > maxBytes && opts.compressOversizedImage) {
          const compressed = await opts.compressOversizedImage(bytes, mimeType, maxBytes);
          if (compressed && compressed.bytes.byteLength > 0 && compressed.bytes.byteLength < bytes.byteLength) {
            const ext = EXT_BY_MIME[compressed.mimeType] ?? ".jpg";
            fileId = await uploadToMivo(
              {
                source: trimmed,
                bytes: compressed.bytes,
                mimeType: compressed.mimeType,
                fileName: `compressed${ext}`,
                field,
                baseUrl,
                ...(query ? { query } : {}),
              },
              ctx,
            );
            rememberFileInfo(baseUrl, fileId, { size: compressed.bytes.byteLength, isImage: true });
            if (cacheUploads) {
              uploadCache.set(cacheKey, fileId);
            }
            return fileId;
          }
        }
        throw uploadErr;
      }

      rememberFileInfo(baseUrl, fileId, { size: bytes.byteLength, isImage: isImageBytes });

      if (isImageBytes && maxBytes > 0 && bytes.byteLength > maxBytes) {
        fileId = await compactOversizedMivoImage(
          baseUrl,
          fileId,
          bytes.byteLength,
          maxBytes,
          { stage: "input", field },
          ctx,
        );
      }

      if (cacheUploads) {
        uploadCache.set(cacheKey, fileId);
      }
      return fileId;
    })();

    if (cacheUploads) {
      uploadInflight.set(cacheKey, work);
    }
    try {
      return await work;
    } finally {
      if (uploadInflight.get(cacheKey) === work) {
        uploadInflight.delete(cacheKey);
      }
    }
  }

  async function resolveOutputUrl(raw: string, ctx: ArtifactHookContext, hint: OutputMediaHint): Promise<string> {
    if (opts.resolveUrl) {
      return opts.resolveUrl(raw, ctx);
    }
    const baseUrl = normalizeBaseUrl(ctx.config.BASE_URL);
    const fileId = baseUrl ? extractMivoFileId(raw, baseUrl) : null;
    let signed: string | null = null;
    if (signOutputUrls && baseUrl && fileId) {
      signed = await signFileId(baseUrl, fileId, ctx.signal);
    }
    // 仅对图片产物：若开启了超限图片预处理，提前检查是否 > 6MB，超限时通过 Mivo 1600 预览图重新入库
    // 并把原图签名 URL 反向绑定到轻量 fileId（UI 展示保留原图清晰度，下游消费直接命中轻量 fileId）
    if (
      hint === "image" &&
      normalizeOversizedOutputImages &&
      maxInputImageBytes > 0 &&
      Number.isFinite(maxInputImageBytes) &&
      baseUrl &&
      fileId
    ) {
      const info = await probeMivoImageFile(baseUrl, fileId, signed ?? undefined, ctx.signal, true);
      if (info && info.isImage && info.size > maxInputImageBytes) {
        const compactId = await compactOversizedMivoImage(
          baseUrl,
          fileId,
          info.size,
          maxInputImageBytes,
          { stage: "output" },
          ctx,
        );
        if (compactId !== fileId && signed) {
          rememberSignedUrl(baseUrl, signed, compactId);
        }
      }
    }
    if (signed) return signed;
    return defaultResolveUrl(raw, ctx, hint);
  }

  async function normalizeLayerDecomposition(
    val: unknown,
    ctx: ArtifactHookContext,
  ): Promise<unknown> {
    if (!isPlainObject(val)) return val;
    const out: Record<string, unknown> = { ...val };
    if (Array.isArray(out.items)) {
      out.items = await Promise.all(
        out.items.map(async (item) => {
          if (!isPlainObject(item)) return item;
          const nextItem: Record<string, unknown> = { ...item };
          if (typeof nextItem.uri === "string" && nextItem.uri.trim()) {
            nextItem.uri = await resolveOutputUrl(nextItem.uri, ctx, "image");
          } else if (typeof nextItem.file_id === "string" && FILE_ID_RE.test(nextItem.file_id.trim())) {
            nextItem.uri = await resolveOutputUrl(nextItem.file_id.trim(), ctx, "image");
          }
          if (typeof nextItem.uri === "string" && nextItem.uri.trim() && (typeof nextItem.url !== "string" || !nextItem.url.trim())) {
            nextItem.url = nextItem.uri;
          }
          return nextItem;
        }),
      );
    }
    return out;
  }

  return {
    async resolveInput(input: unknown, ctx: ArtifactHookContext) {
      if (ctx.driver !== MIVO_DRIVER_NAME || !isPlainObject(input)) {
        return input;
      }

      const next: Record<string, unknown> = { ...input };

      for (const key of Object.keys(next)) {
        const val = next[key];
        if (SINGLE_FILE_ID_FIELDS.has(key) && typeof val === "string") {
          next[key] = await resolveSingleMediaRef(val, key, ctx);
        } else if (ARRAY_FILE_ID_FIELDS.has(key) && Array.isArray(val)) {
          next[key] = await Promise.all(
            val.map((item) => (typeof item === "string" ? resolveSingleMediaRef(item, key, ctx) : item)),
          );
        } else if (key === "references" && Array.isArray(val)) {
          next[key] = await Promise.all(
            val.map(async (item) => {
              if (!isPlainObject(item)) return item;
              const refType = typeof item.type === "string" ? item.type : undefined;
              if (refType === "youtube" || refType === "text") {
                return item;
              }
              if (typeof item.fileId === "string" && item.fileId.trim()) {
                const resolvedId = await resolveSingleMediaRef(item.fileId, "references", ctx, refType);
                return resolvedId === item.fileId ? item : { ...item, fileId: resolvedId };
              }
              if (typeof item.url === "string" && item.url.trim()) {
                const resolvedId = await resolveSingleMediaRef(item.url, "references", ctx, refType);
                const copy: Record<string, unknown> = { ...item, fileId: resolvedId };
                delete copy.url;
                return copy;
              }
              return item;
            }),
          );
        }
      }

      return next;
    },

    async materializeOutput(result: unknown, ctx: ArtifactHookContext) {
      if (ctx.driver !== MIVO_DRIVER_NAME || !isPlainObject(result)) {
        return result;
      }
      const next: Record<string, unknown> = { ...result };
      for (const key of Object.keys(next)) {
        const val = next[key];
        if (val == null) continue;
        if (key in MEDIA_ARRAY_HINTS) {
          next[key] = await normalizeMediaValue(val, ctx, MEDIA_ARRAY_HINTS[key]!, resolveOutputUrl);
        } else if (key === "layerDecomposition" || key === "layer_decomposition") {
          next[key] = await normalizeLayerDecomposition(val, ctx);
        } else if (MEDIA_URL_KEYS.has(key) && typeof val === "string") {
          next[key] = await resolveOutputUrl(val, ctx, "generic");
        }
      }
      return next;
    },
  };
}
