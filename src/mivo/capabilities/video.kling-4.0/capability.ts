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
 * 能力：Kling 4.0（video.kling-4.0）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const videoKling40 = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "video.kling-4.0",
  version: "1",
  status: "experimental",
  tags: ["mivo","video","generate","message-create","kling"],
  description: "Kling 4.0（Mivo 平台）：可灵 4.0 文生视频、全能参考、多关键帧与单视频编辑。",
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
        "const": "kling-4.0",
        "default": "kling-4.0"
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
      "video_clips": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 5,
        "default": []
      },
      "first_frame": {
        "type": "string"
      },
      "last_frame": {
        "type": "string"
      },
      "videoRatio": {
        "type": "string",
        "enum": [
          "16:9",
          "9:16",
          "1:1",
          "21:9",
          "adaptive"
        ],
        "default": "16:9"
      },
      "resolution": {
        "type": "string",
        "enum": [
          "720P",
          "1080P"
        ],
        "default": "1080P"
      },
      "duration": {
        "type": "integer",
        "minimum": 3,
        "maximum": 30,
        "default": 10
      },
      "middle_frames": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 10,
        "default": []
      },
      "creation_mode": {
        "type": "string",
        "enum": [
          "omni",
          "keyframes",
          "edit"
        ],
        "default": "omni"
      },
      "audio_mode": {
        "type": "string",
        "enum": [
          "native",
          "original"
        ],
        "default": "native"
      },
      "reference_ids": {
        "description": "fileId 到稳定素材引用 ID 的映射；省略时以 file_<fileId> 引用",
        "type": "object",
        "additionalProperties": true,
        "default": {}
      },
      "elements": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "pattern": "^[A-Za-z0-9_-]+$"
            },
            "asset_id": {
              "type": "string",
              "minLength": 1
            }
          },
          "required": [
            "id",
            "asset_id"
          ],
          "additionalProperties": false
        },
        "maxItems": 7,
        "default": []
      },
      "voices": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "pattern": "^[A-Za-z0-9_-]+$"
            },
            "asset_id": {
              "type": "string",
              "minLength": 1
            }
          },
          "required": [
            "id",
            "asset_id"
          ],
          "additionalProperties": false
        },
        "maxItems": 3,
        "default": []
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
      "modelType": "KLING",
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
        "videoRatio": "{{input.videoRatio?}}",
        "resolution": "{{input.resolution?}}",
        "duration": "{{input.duration?}}",
        "middle_frames": "{{input.middle_frames?}}",
        "creation_mode": "{{input.creation_mode?}}",
        "audio_mode": "{{input.audio_mode?}}",
        "reference_ids": "{{input.reference_ids?}}",
        "elements": "{{input.elements?}}",
        "voices": "{{input.voices?}}",
        "first_frame": "{{input.first_frame?}}",
        "last_frame": "{{input.last_frame?}}"
      }
    },
    pollIntervalMs: 3000,
    pollMaxIntervalMs: 15000,
  }),
  completion: mivoMessageCompletion("video"),
  rules: [
    {
      "text": "creation_mode: omni 全能参考；keyframes 关键帧；edit 单视频编辑",
      "enforcedBy": "upstream"
    },
    {
      "text": "duration=null 表示自动时长；关键帧模式不传比例",
      "enforcedBy": "upstream"
    },
    {
      "text": "reference_ids 指定稳定引用 ID，排序不会修改 ID",
      "enforcedBy": "upstream"
    },
    {
      "text": "图片最多10张，主体最多7个（视频角色最多3个），音色最多3个，合计最多15项",
      "enforcedBy": "upstream"
    },
    {
      "text": "参考视频与视频角色主体合计最多5个，总时长最多30秒",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "video.kling-4.0",
    "name": "Kling 4.0",
    "kind": "generate",
    "mediaType": "video",
    "outputMediaType": "video",
    "execution": "message.create",
    "models": [
      {
        "modelType": "KLING",
        "enabledVersions": [
          "kling-4.0"
        ]
      }
    ]
  },
});

export default videoKling40;
