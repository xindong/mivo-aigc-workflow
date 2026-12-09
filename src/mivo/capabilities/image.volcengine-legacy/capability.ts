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
 * 能力：火山引擎旧版生图（image.volcengine-legacy）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const imageVolcengineLegacy = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "image.volcengine-legacy",
  version: "1",
  status: "experimental",
  tags: ["mivo","image","generate","message-create","volcengine"],
  description: "火山引擎旧版生图（Mivo 平台）：使用现有 VOLCENGINE handler 的原生字段执行文生图或参考图编辑。",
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
      "prompt": {
        "type": "string",
        "default": ""
      },
      "images": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "default": []
      },
      "image_urls": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "default": []
      },
      "image": {
        "type": "string"
      },
      "base64_data": {
        "type": "string"
      },
      "imgRatio": {
        "type": "string",
        "default": "1:1"
      },
      "n": {
        "type": "integer",
        "minimum": 1,
        "default": 2
      },
      "seeds": {
        "type": "array",
        "items": {
          "type": "integer"
        },
        "default": []
      },
      "scale": {
        "type": "number"
      },
      "promptData": {
        "type": "object",
        "properties": {
          "prompt": {
            "type": "string",
            "default": ""
          },
          "images": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "image_urls": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "image": {
            "type": "string"
          },
          "base64_data": {
            "type": "string"
          },
          "imgRatio": {
            "type": "string",
            "default": "1:1"
          },
          "n": {
            "type": "integer",
            "minimum": 1,
            "default": 2
          },
          "seeds": {
            "type": "array",
            "items": {
              "type": "integer"
            }
          },
          "scale": {
            "type": "number"
          }
        },
        "additionalProperties": false
      },
      "action": {
        "description": "规则：无参考图使用 text_to_image；有参考图使用 seed_edit;imgPrompt=指令编辑(基于参考图的新提示词生成)",
        "type": "string",
        "enum": [
          "text_to_image",
          "seed_edit",
          "imgPrompt"
        ],
        "default": "text_to_image"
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
      "modelType": "VOLCENGINE",
      "role": "cli",
      "title": "生成图片",
      "action": "{{input.action?}}",
      "projectName": "",
      "messageType": "image",
      "payload": {
        "prompt": "{{input.prompt?}}",
        "images": "{{input.images?}}",
        "image_urls": "{{input.image_urls?}}",
        "imgRatio": "{{input.imgRatio?}}",
        "n": "{{input.n?}}",
        "seeds": "{{input.seeds?}}",
        "image": "{{input.image?}}",
        "base64_data": "{{input.base64_data?}}",
        "scale": "{{input.scale?}}",
        "promptData": "{{input.promptData?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("image"),
  rules: [
    {
      "fields": [
        "action"
      ],
      "text": "无参考图使用 text_to_image；有参考图使用 seed_edit;imgPrompt=指令编辑(基于参考图的新提示词生成)",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "image.volcengine-legacy",
    "name": "火山引擎旧版生图",
    "kind": "generate",
    "mediaType": "image",
    "outputMediaType": "image",
    "execution": "message.create",
    "models": [
      {
        "modelType": "VOLCENGINE",
        "enabledVersions": []
      }
    ]
  },
});

export default imageVolcengineLegacy;
