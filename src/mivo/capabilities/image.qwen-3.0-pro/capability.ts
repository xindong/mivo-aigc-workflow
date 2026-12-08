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
 * 能力：Qwen Image 3.0 Pro（image.qwen-3.0-pro）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const imageQwen30Pro = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "image.qwen-3.0-pro",
  version: "1",
  status: "experimental",
  tags: ["mivo","image","generate","message-create","qwen"],
  description: "Qwen Image 3.0 Pro（Mivo 平台）：Qwen Image 3.0 Pro 文生图与图片编辑，支持最多 3 张参考图、1–6 张输出和提示词扩展。",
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
        "const": "qwen-image-3.0-pro",
        "default": "qwen-image-3.0-pro"
      },
      "prompt": {
        "type": "string",
        "default": ""
      },
      "images": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 3,
        "default": []
      },
      "n": {
        "type": "integer",
        "minimum": 1,
        "maximum": 6,
        "default": 1
      },
      "size": {
        "description": "规则：可省略；总像素必须在 512*512 到 2048*2048 之间",
        "type": "string",
        "default": "2048*2048"
      },
      "prompt_extend": {
        "type": "boolean",
        "default": true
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
        "n": "{{input.n?}}",
        "size": "{{input.size?}}",
        "prompt_extend": "{{input.prompt_extend?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("image"),
  rules: [
    {
      "text": "prompt 必须为非空字符串",
      "enforcedBy": "upstream"
    },
    {
      "text": "参考图仅支持 Mivo 文件 ID，每张不超过 10MB",
      "enforcedBy": "upstream"
    },
    {
      "text": "服务端固定关闭 watermark；请求中的 watermark 会被忽略",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "size"
      ],
      "text": "可省略；总像素必须在 512*512 到 2048*2048 之间",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "image.qwen-3.0-pro",
    "name": "Qwen Image 3.0 Pro",
    "kind": "generate",
    "mediaType": "image",
    "outputMediaType": "image",
    "execution": "message.create",
    "models": [
      {
        "modelType": "QWEN",
        "enabledVersions": [
          "qwen-image-3.0-pro"
        ]
      }
    ]
  },
});

export default imageQwen30Pro;
