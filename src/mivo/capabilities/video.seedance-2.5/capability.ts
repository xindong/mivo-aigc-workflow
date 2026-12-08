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
 * 能力：Seedance 2.5（video.seedance-2.5）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const videoSeedance25 = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "video.seedance-2.5",
  version: "1",
  status: "experimental",
  tags: ["mivo","video","generate","message-create","ark"],
  description: "Seedance 2.5（Mivo 平台）：默认推荐 Seedance 2.5，支持文本、图片/视频/音频多模态参考和首尾帧，最长 30 秒；支持参考生成、视频编辑/延长，最高 4K、MP4/MOV 输出，可先生成 480p Draft 预览，再引用 Draft 消息生成 1080p 正式视频。",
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
          "Seedance_2_5"
        ],
        "default": "Seedance_2_5"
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
        "maxItems": 30,
        "default": []
      },
      "video_clips": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 10,
        "default": []
      },
      "audio_clips": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 10,
        "default": []
      },
      "first_frame": {
        "type": "string"
      },
      "last_frame": {
        "type": "string"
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
        "maximum": 30,
        "default": 5
      },
      "audio": {
        "type": "boolean",
        "default": false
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
      "watermark": {
        "type": "boolean",
        "default": false
      },
      "output_format": {
        "type": "string",
        "enum": [
          "mp4",
          "mov"
        ],
        "default": "mp4"
      },
      "omni_reference_task_type": {
        "type": "string",
        "enum": [
          "auto",
          "reference",
          "edit",
          "extend"
        ]
      },
      "draft": {
        "type": "boolean",
        "default": false
      },
      "draft_message_id": {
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
        "credentialSource": "{{input.credentialSource?}}",
        "watermark": "{{input.watermark?}}",
        "output_format": "{{input.output_format?}}",
        "draft": "{{input.draft?}}",
        "first_frame": "{{input.first_frame?}}",
        "last_frame": "{{input.last_frame?}}",
        "omni_reference_task_type": "{{input.omni_reference_task_type?}}",
        "draft_message_id": "{{input.draft_message_id?}}"
      }
    },
    pollIntervalMs: 3000,
    pollMaxIntervalMs: 15000,
  }),
  completion: mivoMessageCompletion("video"),
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "video.seedance-2.5",
    "name": "Seedance 2.5",
    "kind": "generate",
    "mediaType": "video",
    "outputMediaType": "video",
    "execution": "message.create",
    "models": [
      {
        "modelType": "ARK",
        "enabledVersions": [
          "Seedance_2_5"
        ]
      }
    ]
  },
});

export default videoSeedance25;
