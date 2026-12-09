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
 * 能力：Kling 3.0 Omni 文本与参考视频（video.kling-3.0）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const videoKling30 = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "video.kling-3.0",
  version: "1",
  status: "experimental",
  tags: ["mivo","video","generate","message-create","kling"],
  description: "Kling 3.0 Omni 文本与参考视频（Mivo 平台）：Kling 3.0 Omni 支持纯提示词、图片/视频参考、原视频声音和最多 6 个分镜。",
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
        "const": "kling-v3-omni",
        "default": "kling-v3-omni"
      },
      "prompt": {
        "description": "除非满足 customize 多分镜或已有参考素材，否则必填",
        "type": "string",
        "default": ""
      },
      "images": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 7,
        "default": []
      },
      "video_clips": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 1,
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
      "mode": {
        "type": "string",
        "enum": [
          "std",
          "pro"
        ],
        "default": "std"
      },
      "sound": {
        "type": "string",
        "default": "off"
      },
      "video_refer_type": {
        "description": "规则：服务端字段名是 video_refer_type，不是 refer_type",
        "type": "string",
        "enum": [
          "feature",
          "base"
        ],
        "default": "feature"
      },
      "keep_original_sound": {
        "type": "string"
      },
      "multi_shot": {
        "type": "boolean",
        "default": false
      },
      "shot_type": {
        "description": "条件必填：/payload/multi_shot=true",
        "type": "string",
        "enum": [
          "intelligence",
          "customize"
        ]
      },
      "multi_prompt": {
        "description": "条件必填：shot_type=customize",
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "index": {
              "type": "integer",
              "exclusiveMinimum": 0
            },
            "prompt": {
              "type": "string",
              "maxLength": 512
            },
            "duration": {
              "type": "integer",
              "exclusiveMinimum": 0
            }
          },
          "required": [
            "index",
            "prompt",
            "duration"
          ],
          "additionalProperties": false
        },
        "maxItems": 6
      },
      "external_task_id": {
        "type": "string"
      },
      "callback_url": {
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
        "duration": "{{input.duration?}}",
        "mode": "{{input.mode?}}",
        "sound": "{{input.sound?}}",
        "multi_shot": "{{input.multi_shot?}}",
        "video_refer_type": "{{input.video_refer_type?}}",
        "keep_original_sound": "{{input.keep_original_sound?}}",
        "shot_type": "{{input.shot_type?}}",
        "multi_prompt": "{{input.multi_prompt?}}",
        "external_task_id": "{{input.external_task_id?}}",
        "callback_url": "{{input.callback_url?}}"
      }
    },
    pollIntervalMs: 3000,
    pollMaxIntervalMs: 15000,
  }),
  completion: mivoMessageCompletion("video"),
  rules: [
    {
      "text": "video_refer_type=base 时服务端忽略 duration 和 videoRatio",
      "enforcedBy": "upstream"
    },
    {
      "text": "customize 分镜总时长必须等于 duration",
      "enforcedBy": "upstream"
    },
    {
      "text": "图片 JPG/JPEG/PNG，不超过 10MB，尺寸和不低于 300，比例 1:2.5~2.5:1",
      "enforcedBy": "upstream"
    },
    {
      "text": "视频 MP4/MOV，不超过 200MB、3~10 秒、边长 720~2160、24~60fps",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "prompt"
      ],
      "text": "除非满足 customize 多分镜或已有参考素材，否则该字段必填",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "video_refer_type"
      ],
      "text": "服务端字段名是 video_refer_type，不是 refer_type",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "shot_type"
      ],
      "text": "条件必填：/payload/multi_shot=true",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "multi_prompt"
      ],
      "text": "条件必填：shot_type=customize",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "video.kling-3.0",
    "name": "Kling 3.0 Omni 文本与参考视频",
    "kind": "generate",
    "mediaType": "video",
    "outputMediaType": "video",
    "execution": "message.create",
    "models": [
      {
        "modelType": "KLING",
        "enabledVersions": [
          "kling-v3-omni"
        ]
      }
    ]
  },
});

export default videoKling30;
