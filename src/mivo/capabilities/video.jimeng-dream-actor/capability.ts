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
 * 能力：即梦 DreamActor 换角色（video.jimeng-dream-actor）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const videoJimengDreamActor = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "video.jimeng-dream-actor",
  version: "1",
  status: "experimental",
  tags: ["mivo","video","generate","message-create","jimeng"],
  description: "即梦 DreamActor 换角色（Mivo 平台）：一张人物参考图加一段动作视频，生成换角色视频。",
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
        "enum": [
          "3.0",
          "3.0_720P",
          "3.0_FIRST",
          "3.0_720P_FIRST",
          "3.0_FT",
          "3.0_720P_FT",
          "3.0_PRO"
        ],
        "default": "3.0_PRO"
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
          "16:9",
          "4:3",
          "1:1",
          "3:4",
          "9:16",
          "21:9"
        ],
        "default": "16:9"
      },
      "duration": {
        "type": "integer",
        "enum": [
          5,
          10
        ],
        "default": 5
      },
      "seed": {
        "type": "integer",
        "minimum": -1,
        "maximum": 2147483647
      },
      "action": {
        "type": "string",
        "const": "DreamActor",
        "default": "DreamActor"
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
      "modelType": "JIMENG",
      "role": "cli",
      "title": "换角色视频",
      "action": "{{input.action?}}",
      "projectName": "",
      "messageType": "video",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "prompt": "{{input.prompt?}}",
        "images": "{{input.images?}}",
        "video_clips": "{{input.video_clips?}}",
        "videoRatio": "{{input.videoRatio?}}",
        "duration": "{{input.duration?}}",
        "seed": "{{input.seed?}}"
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
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "video.jimeng-dream-actor",
    "name": "即梦 DreamActor 换角色",
    "kind": "generate",
    "mediaType": "video",
    "outputMediaType": "video",
    "execution": "message.create",
    "models": [
      {
        "modelType": "JIMENG",
        "enabledVersions": [
          "3.0",
          "3.0_720P",
          "3.0_FIRST",
          "3.0_720P_FIRST",
          "3.0_FT",
          "3.0_720P_FT",
          "3.0_PRO"
        ]
      }
    ]
  },
});

export default videoJimengDreamActor;
