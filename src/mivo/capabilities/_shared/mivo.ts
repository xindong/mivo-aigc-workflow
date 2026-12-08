/**
 * Mivo 能力定义公共配置、轮询完成态定义与通用错误目录。
 *
 * 所有能力定义保持纯数据可移植（不依赖 Node 模块，也不硬编码内网地址或密钥）。
 */
import type { CompletionDef, ConfigDecl, ErrorRule, JsonSchema, Policy, SecretDecl } from "@miragari/async-exec/core";
import { MIVO_DRIVER_NAME, type MivoChatSessionSpec, type MivoExecutionDef, type MivoOperation } from "../../src/driver.js";

/** Mivo 提交接口均不保证幂等（可能扣费），结果不明时绝不重发 */
export const MIVO_DEFAULT_POLICY: Policy = {
  idempotent: false,
};

/** Base URL 合法格式：http(s):// 且不以斜杠结尾 */
export const MIVO_BASE_URL_PATTERN = "^https?://[^\\s]+(?<!/)$";

/** Mivo 通用部署配置声明（BASE_URL 需包含 /api/v1，不含尾部斜杠） */
export const MIVO_CONFIG: Record<string, ConfigDecl> = {
  BASE_URL: {
    type: "string",
    pattern: MIVO_BASE_URL_PATTERN,
    description: "Mivo API 基础地址（包含 /api/v1，不含尾部斜杠，例如 https://<your-mivo-host>/api/v1）。",
  },
};

/** Mivo 通用密钥声明 */
export const MIVO_SECRETS: Record<string, SecretDecl> = {
  MIVO_API_KEY: {
    description: "Mivo 平台 API Key（mivo_ 开头；由 x-mivo driver 自动通过 POST /state/token 换取并续期 JWT session）。",
  },
};

/** Mivo 消息类任务通用状态映射（与 mivo-server TaskStatus 对齐） */
export const MIVO_TASK_STATUS_MAP: Record<string, "running" | "succeeded" | "failed"> = {
  queued: "running",
  pending: "running",
  processing: "running",
  checking: "running",
  retry: "running",
  unknown: "running",
  completed: "succeeded",
  success: "succeeded",
  failed: "failed",
  failure: "failed",
  error: "failed",
};

/**
 * 构造 Mivo 消息类能力（message.create / message.submit）的 completion 定义。
 * 统一通过 GET /message/{id} 轮询 content.status。
 */
export function mivoMessageCompletion(outputMediaType?: string): CompletionDef {
  const baseResult: Record<string, string> = {
    messageId: "$.id",
    chatSessionId: "$.chatSessionId",
    status: "$.content.status",
    finalPrompt: "$.content.final_prompt",
    buttons: "$.content.buttons",
    extra: "$.content.extra",
    spendTimeSeconds: "$.spendTimeSeconds",
    usage: "$.usage",
  };

  if (outputMediaType === "image") {
    baseResult.images = "$.content.images";
    baseResult.imageNames = "$.content.image_names";
    baseResult.layerDecomposition = "$.content.layer_decomposition";
  } else if (outputMediaType === "video") {
    baseResult.videos = "$.content.videos";
    baseResult.images = "$.content.images";
  } else if (outputMediaType === "audio") {
    baseResult.audios = "$.content.audios";
  } else if (outputMediaType === "model3d") {
    baseResult.modelFiles = "$.content.model_files";
    baseResult.images = "$.content.images";
  } else {
    // 通用工具/事件类能力，可能返回任意媒介产物
    baseResult.images = "$.content.images";
    baseResult.videos = "$.content.videos";
    baseResult.audios = "$.content.audios";
    baseResult.modelFiles = "$.content.model_files";
  }

  return {
    mode: "poll",
    remoteId: "$.id",
    status: {
      path: "$.content.status",
      map: MIVO_TASK_STATUS_MAP,
      default: "running",
    },
    error: "$.content.error",
    result: baseResult,
  };
}

/** 3D 模型格式导出（file.export-model）的 completion 定义，通过 GET /file/export-model/tasks/{taskId} 轮询 */
export const MIVO_MODEL_EXPORT_COMPLETION: CompletionDef = {
  mode: "poll",
  remoteId: "$.taskId",
  status: {
    path: "$.status",
    map: MIVO_TASK_STATUS_MAP,
    default: "running",
  },
  error: "$.error",
  result: {
    taskId: "$.taskId",
    status: "$.status",
    fileId: "$.fileId",
    downloadUrl: "$.downloadUrl",
    actualFormat: "$.actualFormat",
    vendorCode: "$.vendorCode",
    vendorMessage: "$.vendorMessage",
  },
};

/** 构造 Mivo 消息类能力的输出结构 Schema */
export function mivoMessageOutputSchema(outputMediaType?: string): JsonSchema {
  const properties: Record<string, JsonSchema> = {
    messageId: { type: "string", description: "Mivo 消息 ID（可用于后续按钮操作或查询）。" },
    chatSessionId: { type: "string", description: "所属 Mivo 会话 ID。" },
    status: { type: "string", description: "终态状态值（通常为 completed 或 success）。" },
    finalPrompt: { type: ["string", "null"], description: "服务端最终使用的提示词（如有）。" },
    buttons: { type: ["array", "null"], items: { type: "object", additionalProperties: true }, description: "可执行后续动作按钮列表（如有）。" },
    extra: { type: ["array", "null"], items: { type: "object", additionalProperties: true }, description: "服务端附带的扩展元数据（如有）。" },
    spendTimeSeconds: { type: ["number", "null"], description: "服务端任务耗时（秒，如有）。" },
    usage: { type: ["object", "null"], additionalProperties: true, description: "用量与计费快照（如有）。" },
  };

  if (outputMediaType === "image") {
    properties.images = { type: "array", items: { type: "string" }, description: "生成图片路径或文件 ID 列表（如 /file/image/{fileId}，结合 BASE_URL 访问或通过 /file/download/{fileId} 下载）。" };
    properties.imageNames = { type: "array", items: { type: "string" }, description: "生成图片文件名列表。" };
    properties.layerDecomposition = { type: ["object", "null"], additionalProperties: true, description: "图层拆分结构化结果（如有）。" };
  } else if (outputMediaType === "video") {
    properties.videos = { type: "array", items: { type: "object", additionalProperties: true }, description: "生成的视频信息列表。" };
    properties.images = { type: "array", items: { type: "string" }, description: "关联封面/预览图片文件 ID 列表。" };
  } else if (outputMediaType === "audio") {
    properties.audios = { type: "array", items: { type: "object", additionalProperties: true }, description: "生成的音频信息列表。" };
  } else if (outputMediaType === "model3d") {
    properties.modelFiles = { type: ["array", "null"], items: { type: "string" }, description: "生成的 3D 模型文件 ID 列表。" };
    properties.images = { type: "array", items: { type: "string" }, description: "关联预览图片文件 ID 列表。" };
  } else {
    properties.images = { type: "array", items: { type: "string" }, description: "生成的图片文件 ID 列表（如有）。" };
    properties.videos = { type: "array", items: { type: "object", additionalProperties: true }, description: "生成的视频列表（如有）。" };
    properties.audios = { type: "array", items: { type: "object", additionalProperties: true }, description: "生成的音频列表（如有）。" };
    properties.modelFiles = { type: ["array", "null"], items: { type: "string" }, description: "生成的 3D 模型文件 ID 列表（如有）。" };
  }

  return {
    type: "object",
    required: ["messageId", "status"],
    properties,
    additionalProperties: true,
  };
}

/** 3D 模型格式导出任务的输出结构 Schema */
export const MIVO_MODEL_EXPORT_OUTPUT_SCHEMA: JsonSchema = {
  type: "object",
  required: ["taskId", "status"],
  properties: {
    taskId: { type: "string", description: "导出任务 ID。" },
    status: { type: "string", description: "任务终态（completed / success）。" },
    fileId: { type: ["string", "null"], description: "导出后的 Mivo 文件 ID。" },
    downloadUrl: { type: ["string", "null"], description: "导出文件下载地址。" },
    actualFormat: { type: ["string", "null"], description: "实际导出的 3D 文件格式。" },
    vendorCode: { type: ["string", "number", "null"], description: "上游错误码（如有）。" },
    vendorMessage: { type: ["string", "null"], description: "上游错误信息（如有）。" },
  },
  additionalProperties: true,
};

/** 构造 x-mivo execution 块 */
export function mivoExecution(opts: {
  operation: MivoOperation;
  body: Record<string, unknown>;
  chatSession?: MivoChatSessionSpec;
  pollIntervalMs?: number;
  pollMaxIntervalMs?: number;
}): MivoExecutionDef {
  return {
    driver: MIVO_DRIVER_NAME,
    operation: opts.operation,
    baseUrl: "{{config.BASE_URL}}",
    apiKey: "{{secret.MIVO_API_KEY}}",
    ...(opts.chatSession ? { chatSession: opts.chatSession } : {}),
    body: opts.body,
    poll: {
      intervalMs: opts.pollIntervalMs ?? 2000,
      backoff: 1.3,
      maxIntervalMs: opts.pollMaxIntervalMs ?? 10_000,
    },
  };
}

/** Mivo 平台通用错误目录 */
export const MIVO_COMMON_ERRORS: ErrorRule[] = [
  {
    id: "mivo-bad-request",
    match: { status: 400 },
    hint: "请求参数未通过 Mivo 服务端校验（如模型版本、比例、数量或素材约束不满足）。",
    nextAction: "fix_input",
  },
  {
    id: "mivo-unauthorized",
    match: { status: 401 },
    hint: "Mivo API Key 无效、已过期或已撤销，请检查环境变量 MIVO_API_KEY。",
    nextAction: "ask_user",
  },
  {
    id: "mivo-forbidden",
    match: { status: 403 },
    hint: "当前 Mivo 账号无权限执行该操作或访问目标资源（消息/文件）。",
    nextAction: "abort",
  },
  {
    id: "mivo-rate-limited",
    match: { status: 429 },
    hint: "触发 Mivo 提交频率限制（如同一用户短时间内连续发送消息），请稍后重试。",
    nextAction: "wait",
  },
  {
    id: "mivo-server-error",
    match: { status: [500, 502, 503, 504] },
    hint: "Mivo 服务端或上游模型网关暂时异常；若提交阶段出现 5xx 请先核对 Mivo 消息记录确认是否已入队，避免重复计费。",
    nextAction: "ask_user",
  },
];
