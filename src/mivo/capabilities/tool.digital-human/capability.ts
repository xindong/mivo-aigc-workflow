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
 * 能力：即梦数字人 OmniHuman（tool.digital-human）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const toolDigitalHuman = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "tool.digital-human",
  version: "1",
  status: "experimental",
  tags: ["mivo","tool","video","generate","message-create","jimeng"],
  description: "即梦数字人 OmniHuman（Mivo 平台）：一张人物参考图加一段音频驱动数字人视频；作为工具能力，不参与通用视频模型路由。",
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
        "const": "1.5",
        "default": "1.5"
      },
      "prompt": {
        "type": "string",
        "default": ""
      },
      "images": {
        "description": "规则：下游使用第一张人物图",
        "type": "array",
        "items": {
          "type": "string"
        },
        "minItems": 1,
        "maxItems": 1,
        "default": []
      },
      "audio_clips": {
        "description": "规则：下游使用第一段音频",
        "type": "array",
        "items": {
          "type": "string"
        },
        "minItems": 1,
        "maxItems": 1,
        "default": []
      },
      "pe_fast_mode": {
        "type": "boolean",
        "default": false
      },
      "seed": {
        "type": "integer",
        "minimum": -1,
        "maximum": 2147483647,
        "default": -1
      }
    }
  },
  output: mivoMessageOutputSchema("video"),
  policy: MIVO_DEFAULT_POLICY,
  execution: mivoExecution({
    operation: "message.create",
    chatSession: {
      "strategy": "createOrReuse",
      "target": "/chatSessionId",
      "type": "digital_character"
    },
    body: {
      "chatSessionId": "{{input.chatSessionId?}}",
      "modelType": "JIMENG",
      "role": "cli",
      "title": "数字人",
      "action": "OmniHuman",
      "projectName": "",
      "messageType": "video",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "prompt": "{{input.prompt?}}",
        "images": "{{input.images?}}",
        "audio_clips": "{{input.audio_clips?}}",
        "pe_fast_mode": "{{input.pe_fast_mode?}}",
        "seed": "{{input.seed?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("video"),
  rules: [
    {
      "text": "图片和音频都必填",
      "enforcedBy": "upstream"
    },
    {
      "text": "这是数字人工具，不替代 Seedance/Kling 通用视频模型",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "images"
      ],
      "text": "下游使用第一张人物图",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "audio_clips"
      ],
      "text": "下游使用第一段音频",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "tool.digital-human",
    "name": "即梦数字人 OmniHuman",
    "kind": "generate",
    "mediaType": "tool",
    "outputMediaType": "video",
    "execution": "message.create",
    "models": [
      {
        "modelType": "JIMENG",
        "enabledVersions": [
          "1.5"
        ]
      }
    ]
  },
});

export default toolDigitalHuman;
