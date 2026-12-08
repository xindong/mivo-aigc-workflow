import { CAPABILITY_SCHEMA_URL, defineCapability } from "@miragari/async-exec/core";
import {
  MIVO_COMMON_ERRORS,
  MIVO_CONFIG,
  MIVO_DEFAULT_POLICY,
  MIVO_SECRETS,
  mivoExecution,
  mivoMessageCompletion,
  mivoMessageOutputSchema,
} from "../_shared/mivo.js";

/**
 * 能力：图像智能超分（tool.super-resolution）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 * 仅开放即梦智能高清（jimeng_smart_hd）4K/8K 超分，不暴露旧版阿里云 2x/4x 分支。
 */
export const toolSuperResolution = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "tool.super-resolution",
  version: "1",
  status: "experimental",
  tags: ["mivo", "tool", "image", "generate", "message-create", "jimeng-smart-hd"],
  description: "图像智能超分（Mivo 平台）：使用即梦智能高清将单张图片自动超分提升到 4K/8K。",
  config: MIVO_CONFIG,
  secrets: MIVO_SECRETS,
  input: {
    type: "object",
    required: ["images"],
    properties: {
      chatSessionId: {
        type: "string",
        minLength: 1,
        description: "可选：显式指定 Mivo 会话 ID；不传时由 x-mivo driver 自动创建/复用或从父消息继承。",
      },
      images: {
        description: "待超分的单张图片（仅支持 JPG/PNG、小于 4.7MB、宽高均为 32~4096px、宽高比 1:3~3:1）。",
        type: "array",
        items: {
          type: "string",
        },
        minItems: 1,
        maxItems: 1,
      },
      resolution: {
        description: "目标清晰度：原图长边达到 3840px 时用 8k，否则用 4k；无法取得尺寸时默认 4k。",
        type: "string",
        enum: ["4k", "8k"],
        default: "4k",
      },
      scale: {
        description: "即梦智能高清超分强度参数（0~100，默认 1）。",
        type: "integer",
        minimum: 0,
        maximum: 100,
        default: 1,
      },
    },
  },
  output: mivoMessageOutputSchema("image"),
  policy: MIVO_DEFAULT_POLICY,
  execution: mivoExecution({
    operation: "message.create",
    chatSession: {
      strategy: "createOrReuse",
      target: "/chatSessionId",
      type: "tool",
    },
    body: {
      chatSessionId: "{{input.chatSessionId?}}",
      modelType: "ALICLOUD",
      role: "cli",
      title: "工具",
      action: "super_resolution",
      projectName: "",
      messageType: "image",
      payload: {
        images: "{{input.images}}",
        resolution: "{{input.resolution?}}",
        provider: "jimeng_smart_hd",
        scale: "{{input.scale?}}",
      },
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("image"),
  rules: [
    {
      text: "仅使用即梦智能高清（jimeng_smart_hd），必须单张图片输入且 resolution 只能为 4k 或 8k",
      enforcedBy: "sdk",
    },
    {
      text: "即梦智能高清仅支持 JPG/PNG、小于 4.7MB、宽高均为 32~4096px、宽高比为 1:3~3:1",
      enforcedBy: "upstream",
    },
    {
      text: "不要传 modelFormat",
      enforcedBy: "upstream",
    },
    {
      fields: ["resolution"],
      text: "原图长边达到 3840px 时用 8k，否则用 4k；无法取得尺寸时默认 4k",
      enforcedBy: "upstream",
    },
    {
      fields: ["scale"],
      text: "jimeng_smart_hd 支持 0~100，默认 1",
      enforcedBy: "sdk",
    },
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    sourceId: "tool.super-resolution",
    name: "图像智能超分",
    kind: "generate",
    mediaType: "tool",
    outputMediaType: "image",
    execution: "message.create",
    models: [
      {
        modelType: "ALICLOUD",
        enabledVersions: [],
      },
    ],
  },
});

export default toolSuperResolution;
