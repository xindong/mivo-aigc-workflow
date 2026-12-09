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
 * 能力：Seedance 2.0 / Fast（video.seedance-2.0）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const videoSeedance20 = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "video.seedance-2.0",
  version: "1",
  status: "experimental",
  tags: ["mivo","video","generate","message-create","ark"],
  description: "Seedance 2.0 / Fast（Mivo 平台）：Seedance 2.0 / Fast 文生视频及图片、视频、音频多模态参考，最长 15 秒；最多 9 张图、3 段视频、3 段音频，Fast 仅支持 480p/720p。",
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
        "description": "Seedance 公开版本名。",
        "type": "string",
        "enum": [
          "Seedance_2_0",
          "Seedance_2_0_Fast"
        ],
        "default": "Seedance_2_0"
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
        "description": "出视频比例。",
        "type": "string",
        "enum": [
          "16:9",
          "9:16",
          "1:1",
          "4:3",
          "3:4",
          "21:9",
          "keep_ratio",
          "adaptive"
        ],
        "default": "adaptive"
      },
      "resolution": {
        "description": "出视频清晰度档位。",
        "type": "string",
        "enum": [
          "480P",
          "720P",
          "1080P",
          "4K"
        ],
        "default": "720P"
      },
      "duration": {
        "type": "integer",
        "maximum": 15,
        "default": -1
      },
      "audio": {
        "type": "boolean",
        "default": true
      },
      "credentialSource": {
        "description": "平台钥或个人钥。",
        "type": "string",
        "enum": [
          "platform",
          "personal"
        ],
        "default": "platform"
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
      "modelType": "ARK",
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
        "audio": "{{input.audio?}}",
        "credentialSource": "{{input.credentialSource?}}"
      }
    },
    pollIntervalMs: 3000,
    pollMaxIntervalMs: 15000,
  }),
  completion: mivoMessageCompletion("video"),
  rules: [
    {
      "text": "最多 9 张图片、3 段视频、3 段音频，参考素材总大小不超过 64MB",
      "enforcedBy": "upstream"
    },
    {
      "text": "参考图片单张不超过 30MB，边长 300~6000px，宽高比严格在 0.4~2.5 之间",
      "enforcedBy": "upstream"
    },
    {
      "text": "参考视频仅 MP4/MOV，单段不超过 50MB、2~15 秒、24~60fps",
      "enforcedBy": "upstream"
    },
    {
      "text": "参考音频仅 WAV/MP3，单段不超过 15MB、2~15 秒；仅有音频时 prompt 仍必填",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "resolution"
      ],
      "text": "各模型版本支持的取值范围不同：Seedance_2_0_Fast: 480P/720P",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "video.seedance-2.0",
    "name": "Seedance 2.0 / Fast",
    "kind": "generate",
    "mediaType": "video",
    "outputMediaType": "video",
    "execution": "message.create",
    "models": [
      {
        "modelType": "ARK",
        "enabledVersions": [
          "Seedance_2_0",
          "Seedance_2_0_Fast"
        ]
      }
    ]
  },
});

export default videoSeedance20;
