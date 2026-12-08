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
 * 能力：Qwen Wan 2.7 Image Pro（image.qwen-wan2.7）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const imageQwenWan27 = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "image.qwen-wan2.7",
  version: "1",
  status: "experimental",
  tags: ["mivo","image","generate","message-create","qwen"],
  description: "Qwen Wan 2.7 Image Pro（Mivo 平台）：通义万相 Wan 2.7 Pro 文生图与最多 9 张参考图编辑。",
  config: MIVO_CONFIG,
  secrets: MIVO_SECRETS,
  input: {
    "type": "object",
    "properties": {
      "chatSessionId": {
        "type": "string",
        "minLength": 1,
        "description": "可选：显式指定 Mivo 会话 ID；不传时由 x-mivo driver 自动创建/复用或从父消息继承。"
      },
      "version": {
        "type": "string",
        "const": "wan2.7-image-pro",
        "default": "wan2.7-image-pro"
      },
      "prompt": {
        "type": "string",
        "maxLength": 5000,
        "default": ""
      },
      "images": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 9,
        "default": []
      },
      "imgRatio": {
        "type": "string",
        "default": "1:1"
      },
      "n": {
        "type": "integer",
        "enum": [
          1,
          2,
          4
        ],
        "default": 2
      },
      "size": {
        "type": "string",
        "default": "2048*2048"
      },
      "thinking_mode": {
        "type": "boolean",
        "default": true
      },
      "watermark": {
        "type": "boolean",
        "default": false
      }
    }
  },
  output: mivoMessageOutputSchema("image"),
  policy: MIVO_DEFAULT_POLICY,
  execution: mivoExecution({
    operation: "message.create",
    chatSession: {
      "strategy": "createOrReuse",
      "target": "/chatSessionId",
      "type": "freeform"
    },
    body: {
      "chatSessionId": "{{input.chatSessionId?}}",
      "modelType": "QWEN",
      "role": "cli",
      "title": "生成图片",
      "action": "imagine",
      "projectName": "",
      "messageType": "image",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "prompt": "{{input.prompt?}}",
        "images": "{{input.images?}}",
        "imgRatio": "{{input.imgRatio?}}",
        "n": "{{input.n?}}",
        "size": "{{input.size?}}",
        "thinking_mode": "{{input.thinking_mode?}}",
        "watermark": "{{input.watermark?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("image"),
  rules: [
    {
      "text": "W*H 宽高比在 1:8 到 8:1",
      "enforcedBy": "upstream"
    },
    {
      "text": "文生图总像素 768*768 到 4096*4096",
      "enforcedBy": "upstream"
    },
    {
      "text": "图生图总像素 768*768 到 2048*2048",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "image.qwen-wan2.7",
    "name": "Qwen Wan 2.7 Image Pro",
    "kind": "generate",
    "mediaType": "image",
    "outputMediaType": "image",
    "execution": "message.create",
    "models": [
      {
        "modelType": "QWEN",
        "enabledVersions": [
          "wan2.7-image-pro"
        ]
      }
    ]
  },
});

export default imageQwenWan27;
