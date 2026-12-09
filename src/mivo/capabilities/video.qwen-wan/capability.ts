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
 * 能力：通义万相视频（video.qwen-wan）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const videoQwenWan = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "video.qwen-wan",
  version: "1",
  status: "experimental",
  tags: ["mivo","video","generate","message-create","qwen"],
  description: "通义万相视频（Mivo 平台）：Wan 2.5/2.6 文生/图生视频，参考生视频模式支持最多 5 个有序图片/视频素材；支持参考音频和单/多镜头，输出 720P/1080P 视频。",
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
          "wan2.6",
          "wan2.5"
        ],
        "default": "wan2.6"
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
      "videoRatio": {
        "type": "string",
        "enum": [
          "16:9",
          "9:16",
          "1:1",
          "4:3",
          "3:4"
        ],
        "default": "9:16"
      },
      "resolution": {
        "type": "string",
        "enum": [
          "720P",
          "1080P"
        ],
        "default": "720P"
      },
      "duration": {
        "type": "integer",
        "minimum": 5,
        "maximum": 15,
        "default": 5
      },
      "audio": {
        "type": "boolean",
        "default": true
      },
      "shot_type": {
        "type": "string",
        "enum": [
          "single",
          "multi"
        ],
        "default": "single"
      },
      "audio_urls": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 1,
        "default": []
      },
      "prompt_extend": {
        "type": "boolean",
        "default": true
      },
      "reference_urls": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 5,
        "default": []
      },
      "action": {
        "type": "string",
        "enum": [
          "generate_video",
          "by_image",
          "by_first_and_tail",
          "by_text"
        ],
        "default": "generate_video"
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
      "title": "生成视频",
      "action": "{{input.action?}}",
      "projectName": "",
      "messageType": "video",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "prompt": "{{input.prompt?}}",
        "images": "{{input.images?}}",
        "videoRatio": "{{input.videoRatio?}}",
        "resolution": "{{input.resolution?}}",
        "duration": "{{input.duration?}}",
        "audio": "{{input.audio?}}",
        "shot_type": "{{input.shot_type?}}",
        "audio_urls": "{{input.audio_urls?}}",
        "prompt_extend": "{{input.prompt_extend?}}",
        "reference_urls": "{{input.reference_urls?}}"
      }
    },
    pollIntervalMs: 3000,
    pollMaxIntervalMs: 15000,
  }),
  completion: mivoMessageCompletion("video"),
  rules: [
    {
      "text": "Wan2.6 不支持 480P",
      "enforcedBy": "upstream"
    },
    {
      "text": "2 张及以上参考图时前端只开放 5 秒",
      "enforcedBy": "upstream"
    },
    {
      "text": "文生视频按比例和清晰度映射成固定像素",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "video.qwen-wan",
    "name": "通义万相视频",
    "kind": "generate",
    "mediaType": "video",
    "outputMediaType": "video",
    "execution": "message.create",
    "models": [
      {
        "modelType": "QWEN",
        "enabledVersions": [
          "wan2.6",
          "wan2.5"
        ]
      }
    ]
  },
});

export default videoQwenWan;
