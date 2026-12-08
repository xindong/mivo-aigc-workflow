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
 * 能力：Seedream 5 图层拆分（image.seedream-layer-separation）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const imageSeedreamLayerSeparation = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "image.seedream-layer-separation",
  version: "1",
  status: "experimental",
  tags: ["mivo","image","generate","message-create","ark"],
  description: "Seedream 5 图层拆分（Mivo 平台）：Seedream 5.5/Pro/Flash 将单张图片拆成可编辑图层；支持自动或 1K/1.5K/2K 尺寸及 PNG/JPEG 图层输出。",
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
        "description": "Ark facade 接受的 Seedream 公开版本名。",
        "type": "string",
        "enum": [
          "Seedream_5_5",
          "Seedream_5_0_Pro",
          "Seedream_5_0_Flash"
        ],
        "default": "Seedream_5_5"
      },
      "prompt": {
        "type": "string",
        "default": ""
      },
      "credentialSource": {
        "description": "平台钥或个人钥。",
        "type": "string",
        "enum": [
          "platform",
          "personal"
        ],
        "default": "platform"
      },
      "image": {
        "type": "string",
        "default": ""
      },
      "layer_decomposition": {
        "type": "boolean",
        "default": true
      },
      "size": {
        "type": "string",
        "enum": [
          "auto",
          "1K",
          "1.5K",
          "2K"
        ],
        "default": "auto"
      },
      "output_format": {
        "type": "string",
        "enum": [
          "jpeg",
          "png"
        ],
        "default": "jpeg"
      },
      "layer_decomposition_options": {
        "description": "Seedream 5.5 图层拆分选项。",
        "type": "object",
        "properties": {
          "max_images": {
            "type": "integer",
            "minimum": 2,
            "maximum": 100,
            "default": 30
          },
          "text_recognition": {
            "type": "boolean",
            "default": false
          }
        },
        "additionalProperties": false,
        "default": {
          "max_images": 30,
          "text_recognition": false
        }
      },
      "action": {
        "description": "规则：imgPrompt=指令编辑(基于参考图的新提示词生成)",
        "type": "string",
        "enum": [
          "imagine",
          "modal",
          "imgPrompt"
        ],
        "default": "imagine"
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
      "modelType": "ARK",
      "role": "cli",
      "title": "图层拆分",
      "action": "{{input.action?}}",
      "projectName": "",
      "messageType": "image",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "prompt": "{{input.prompt?}}",
        "credentialSource": "{{input.credentialSource?}}",
        "image": "{{input.image?}}",
        "layer_decomposition": "{{input.layer_decomposition?}}",
        "size": "{{input.size?}}",
        "output_format": "{{input.output_format?}}",
        "layer_decomposition_options": "{{input.layer_decomposition_options?}}"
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
      "text": "imgPrompt=指令编辑(基于参考图的新提示词生成)",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "image.seedream-layer-separation",
    "name": "Seedream 5 图层拆分",
    "kind": "generate",
    "mediaType": "image",
    "outputMediaType": "image",
    "execution": "message.create",
    "models": [
      {
        "modelType": "ARK",
        "enabledVersions": [
          "Seedream_5_5",
          "Seedream_5_0_Pro",
          "Seedream_5_0_Flash"
        ]
      }
    ]
  },
});

export default imageSeedreamLayerSeparation;
