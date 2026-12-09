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
 * 能力：通义万相换角色（video.qwen-animate）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const videoQwenAnimate = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "video.qwen-animate",
  version: "1",
  status: "experimental",
  tags: ["mivo","video","generate","message-create","qwen"],
  description: "通义万相换角色（Mivo 平台）：Wan 2.2 用一张人物图和一段动作视频驱动角色动画，支持仅换角色、同时替换角色与场景、舞蹈三种模式。",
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
        "const": "wan2.2",
        "default": "wan2.2"
      },
      "images": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "minItems": 1,
        "maxItems": 1,
        "default": []
      },
      "video_clips": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "minItems": 1,
        "maxItems": 1,
        "default": []
      },
      "videoRatio": {
        "type": "string",
        "enum": [
          "9:16"
        ]
      },
      "mode": {
        "type": "string"
      },
      "check_image": {
        "type": "boolean",
        "default": true
      },
      "use_ref_img_bg": {
        "type": "boolean",
        "default": false
      },
      "action": {
        "description": "规则：仅换角色 animate_mix；角色与场景 animate_move；舞蹈 animate_anyone",
        "type": "string",
        "enum": [
          "animate_mix",
          "animate_move",
          "animate_anyone"
        ],
        "default": "animate_mix"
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
      "type": "video"
    },
    body: {
      "chatSessionId": "{{input.chatSessionId?}}",
      "modelType": "QWEN",
      "role": "cli",
      "title": "换角色视频",
      "action": "{{input.action?}}",
      "projectName": "",
      "messageType": "video",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "images": "{{input.images?}}",
        "video_clips": "{{input.video_clips?}}",
        "check_image": "{{input.check_image?}}",
        "use_ref_img_bg": "{{input.use_ref_img_bg?}}",
        "videoRatio": "{{input.videoRatio?}}",
        "mode": "{{input.mode?}}"
      }
    },
    pollIntervalMs: 3000,
    pollMaxIntervalMs: 15000,
  }),
  completion: mivoMessageCompletion("video"),
  rules: [
    {
      "text": "必须提供人物图和动作视频",
      "enforcedBy": "upstream"
    },
    {
      "text": "舞蹈模版用图片背景时比例固定 9:16",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "action"
      ],
      "text": "仅换角色 animate_mix；角色与场景 animate_move；舞蹈 animate_anyone",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "video.qwen-animate",
    "name": "通义万相换角色",
    "kind": "generate",
    "mediaType": "video",
    "outputMediaType": "video",
    "execution": "message.create",
    "models": [
      {
        "modelType": "QWEN",
        "enabledVersions": [
          "wan2.2"
        ]
      }
    ]
  },
});

export default videoQwenAnimate;
