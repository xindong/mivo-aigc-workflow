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
 * 能力：BRIA 去背景（tool.remove-background）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const toolRemoveBackground = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "tool.remove-background",
  version: "1",
  status: "experimental",
  tags: ["mivo","tool","image","generate","message-create","bria"],
  description: "BRIA 去背景（Mivo 平台）：使用 BRIA 对单张图片抠图、移除背景，输出透明背景的主体图。",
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
        "minItems": 1,
        "maxItems": 1,
        "default": []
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
      "type": "tool"
    },
    body: {
      "chatSessionId": "{{input.chatSessionId?}}",
      "modelType": "BRIA",
      "role": "cli",
      "title": "工具",
      "action": "segment",
      "projectName": "",
      "messageType": "image",
      "payload": {
        "images": "{{input.images?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("image"),
  rules: [
    {
      "text": "Mivo 产品只按单张输入调用；不要传 modelFormat",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "tool.remove-background",
    "name": "BRIA 去背景",
    "kind": "generate",
    "mediaType": "tool",
    "outputMediaType": "image",
    "execution": "message.create",
    "models": [
      {
        "modelType": "BRIA",
        "enabledVersions": []
      }
    ]
  },
});

export default toolRemoveBackground;
