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
 * 能力：Midjourney 图片描述（tool.midjourney-describe）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const toolMidjourneyDescribe = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "tool.midjourney-describe",
  version: "1",
  status: "experimental",
  tags: ["mivo","tool","generate","message-create","mj"],
  description: "Midjourney 图片描述（Mivo 平台）：使用 Midjourney Describe 分析单张图片，反推生成提示词。",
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
      "images": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 1,
        "default": []
      },
      "base64Array": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 1,
        "default": []
      }
    }
  },
  output: mivoMessageOutputSchema("tool"),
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
      "modelType": "MJ",
      "role": "cli",
      "title": "描述图片",
      "action": "describe",
      "projectName": "",
      "messageType": "image",
      "payload": {
        "images": "{{input.images?}}",
        "base64Array": "{{input.base64Array?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("tool"),
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "tool.midjourney-describe",
    "name": "Midjourney 图片描述",
    "kind": "generate",
    "mediaType": "tool",
    "execution": "message.create",
    "models": [
      {
        "modelType": "MJ",
        "enabledVersions": []
      }
    ]
  },
});

export default toolMidjourneyDescribe;
