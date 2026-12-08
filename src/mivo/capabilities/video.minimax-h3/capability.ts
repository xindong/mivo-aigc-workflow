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
 * 能力：MiniMax H3 视频生成（video.minimax-h3）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const videoMinimaxH3 = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "video.minimax-h3",
  version: "1",
  status: "experimental",
  tags: ["mivo","video","generate","message-create","minimax"],
  description: "MiniMax H3 视频生成（Mivo 平台）：MiniMax H3 支持纯文本、全能参考或首尾帧视频生成，输出 768P/2K、4–15 秒视频。",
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
        "const": "MiniMax-H3",
        "default": "MiniMax-H3"
      },
      "prompt": {
        "type": "string",
        "maxLength": 7000,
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
      "video_clips": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 3,
        "default": []
      },
      "audio_clips": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 3,
        "default": []
      },
      "videoRatio": {
        "type": "string",
        "enum": [
          "adaptive",
          "21:9",
          "16:9",
          "4:3",
          "1:1",
          "3:4",
          "9:16"
        ],
        "default": "16:9"
      },
      "resolution": {
        "type": "string",
        "enum": [
          "768P",
          "2K"
        ],
        "default": "768P"
      },
      "duration": {
        "type": "integer",
        "minimum": 4,
        "maximum": 15,
        "default": 5
      },
      "firstFrame": {
        "type": "string"
      },
      "lastFrame": {
        "type": "string"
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
      "modelType": "MINIMAX",
      "role": "cli",
      "title": "生成视频",
      "action": "generate_video",
      "projectName": "",
      "messageType": "video",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "prompt": "{{input.prompt?}}",
        "images": "{{input.images?}}",
        "video_clips": "{{input.video_clips?}}",
        "audio_clips": "{{input.audio_clips?}}",
        "videoRatio": "{{input.videoRatio?}}",
        "resolution": "{{input.resolution?}}",
        "duration": "{{input.duration?}}",
        "firstFrame": "{{input.firstFrame?}}",
        "lastFrame": "{{input.lastFrame?}}"
      }
    },
    pollIntervalMs: 3000,
    pollMaxIntervalMs: 15000,
  }),
  completion: mivoMessageCompletion("video"),
  rules: [
    {
      "text": "全能参考图片/视频/音频总数不超过 12",
      "enforcedBy": "upstream"
    },
    {
      "text": "图片不超过 30MB；视频不超过 50MB；音频不超过 15MB",
      "enforcedBy": "upstream"
    },
    {
      "text": "视频和音频单段 2–15 秒且各自总时长不超过 15 秒",
      "enforcedBy": "upstream"
    },
    {
      "text": "首尾帧模式强制 adaptive；纯文生视频不能使用 adaptive",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "video.minimax-h3",
    "name": "MiniMax H3 视频生成",
    "kind": "generate",
    "mediaType": "video",
    "outputMediaType": "video",
    "execution": "message.create",
    "models": [
      {
        "modelType": "MINIMAX",
        "enabledVersions": [
          "MiniMax-H3"
        ]
      }
    ]
  },
});

export default videoMinimaxH3;
