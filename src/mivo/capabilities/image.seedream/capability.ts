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
 * 能力：Seedream（image.seedream）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const imageSeedream = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "image.seedream",
  version: "1",
  status: "experimental",
  tags: ["mivo","image","generate","message-create","ark"],
  description: "Seedream（Mivo 平台）：Seedream 5.5/5 Pro/Flash/Lite 与 4.5/4.0 文生图，支持最多 10 张参考图编辑和自定义尺寸；5.5 输出 1 至 30 张，5 Pro/Flash 输出 1/2/4 张，旧版本保留自动组图。",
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
          "Seedream_5_0_Flash",
          "Seedream_5_0_lite",
          "Seedream_4_5",
          "Seedream_4_0"
        ],
        "default": "Seedream_5_5"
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
        "maxItems": 10,
        "default": []
      },
      "imgRatio": {
        "type": "string",
        "default": "1024:1024"
      },
      "resolution": {
        "type": "string",
        "enum": [
          "512",
          "1K",
          "2K",
          "3K",
          "4K"
        ]
      },
      "n": {
        "description": "规则：5.0 Pro/Flash 仅支持 1/2/4；5.5 支持 1 至 30；旧版本 -1 表示自动组图",
        "type": "integer",
        "enum": [
          1,
          2,
          4,
          3,
          5,
          6,
          7,
          8,
          9,
          10,
          11,
          12,
          13,
          14,
          15,
          16,
          17,
          18,
          19,
          20,
          21,
          22,
          23,
          24,
          25,
          26,
          27,
          28,
          29,
          30
        ],
        "minimum": -1,
        "maximum": 30,
        "default": 1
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
      "tools": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": true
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
      "type": "freeform"
    },
    body: {
      "chatSessionId": "{{input.chatSessionId?}}",
      "modelType": "ARK",
      "role": "cli",
      "title": "生成图片",
      "action": "{{input.action?}}",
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
        "credentialSource": "{{input.credentialSource?}}",
        "resolution": "{{input.resolution?}}",
        "tools": "{{input.tools?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("image"),
  rules: [
    {
      "fields": [
        "n"
      ],
      "text": "各模型版本支持的取值范围不同：Seedream_5_0_Pro: 1/2/4；Seedream_5_0_Flash: 1/2/4；Seedream_5_5: 1/2/3/4/5/6/7/8/9/10/11/12/13/14/15/16/17/18/19/20/21/22/23/24/25/26/27/28/29/30",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "n"
      ],
      "text": "各模型版本数值上限不同：Seedream_5_5 上限 30",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "n"
      ],
      "text": "5.0 Pro/Flash 仅支持 1/2/4；5.5 支持 1 至 30；旧版本 -1 表示自动组图",
      "enforcedBy": "upstream"
    },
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
    "sourceId": "image.seedream",
    "name": "Seedream",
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
          "Seedream_5_0_Flash",
          "Seedream_5_0_lite",
          "Seedream_4_5",
          "Seedream_4_0"
        ]
      }
    ]
  },
});

export default imageSeedream;
