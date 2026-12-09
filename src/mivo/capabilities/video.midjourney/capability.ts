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
 * 能力：Midjourney 视频（video.midjourney）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const videoMidjourney = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "video.midjourney",
  version: "1",
  status: "experimental",
  tags: ["mivo","video","generate","message-create","mj"],
  description: "Midjourney 视频（Mivo 平台）：使用 Midjourney 原生 --video 协议生成视频，可提供首帧和尾帧，并选择低/高运动强度及循环播放。",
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
      "v": {
        "type": "string",
        "enum": [
          "8.1",
          "7.0",
          "6.1"
        ],
        "default": "8.1"
      },
      "niji": {
        "type": "string"
      },
      "q": {
        "description": "规则：画质取值以 enumByVersion 为准；不支持或冲突时采用默认画质；适用版本：--v 7.0 / --v 6.1",
        "type": "string",
        "enum": [
          "0.5",
          "1",
          "2",
          "4"
        ]
      },
      "s": {
        "description": "规则：风格化强度 s，范围 0-1000",
        "type": "string",
        "minimum": 0,
        "maximum": 1000
      },
      "raw": {
        "type": "string"
      },
      "p": {
        "description": "规则：个性化 profile code，不带 --p 前缀",
        "type": "string"
      },
      "seed": {
        "type": "integer",
        "minimum": 0,
        "maximum": 4294967295
      },
      "extra_prompt": {
        "description": "规则：补充提示词，不作为 CLI 参数",
        "type": "string"
      },
      "sref": {
        "description": "规则：风格参考远端 file ID；适用版本：--v 8.1 / --v 7.0 / --v 6.1",
        "type": "string"
      },
      "sw": {
        "description": "规则：风格参考权重，默认 100；适用版本：--v 8.1 / --v 7.0 / --v 6.1",
        "type": "string",
        "minimum": 0,
        "maximum": 1000
      },
      "cref": {
        "description": "规则：角色参考远端 file ID；V8 自动转为 Edit 参考图；适用版本：--v 6.1",
        "type": "string"
      },
      "cw": {
        "description": "规则：角色参考权重，默认 100；适用版本：--v 6.1",
        "type": "string",
        "minimum": 0,
        "maximum": 100
      },
      "oref": {
        "description": "规则：全方位参考远端 file ID；V8 自动转为 Edit 参考图；适用版本：--v 7.0",
        "type": "string"
      },
      "ow": {
        "description": "规则：全方位参考权重，默认 100；适用版本：--v 7.0",
        "type": "string",
        "minimum": 1,
        "maximum": 1000
      },
      "iws": {
        "description": "规则：视频不支持参考图权重，不要传入 iws",
        "type": "string"
      },
      "no": {
        "description": "规则：负面提示词，后端映射为 --no",
        "type": "string"
      },
      "motion": {
        "type": "string",
        "enum": [
          "low",
          "high"
        ],
        "default": "low"
      },
      "video": {
        "type": "string",
        "enum": [
          "0",
          "1",
          0,
          1
        ],
        "default": "1"
      },
      "loop": {
        "type": "string",
        "enum": [
          "0",
          "1",
          0,
          1
        ]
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
        "maxItems": 2,
        "default": []
      },
      "imgRatio": {
        "type": "string",
        "enum": [
          "1:1",
          "16:9",
          "9:16"
        ],
        "default": "1:1"
      },
      "videoRatio": {
        "type": "string",
        "enum": [
          "",
          "1:1",
          "16:9",
          "9:16"
        ],
        "default": "1:1"
      },
      "smarted": {
        "type": "boolean",
        "default": true
      },
      "systemPrompt": {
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
      "modelType": "MJ",
      "role": "cli",
      "title": "生成视频",
      "action": "generate_video",
      "projectName": "",
      "messageType": "image",
      "modelFormat": {
        "v": "{{input.v?}}",
        "motion": "{{input.motion?}}",
        "video": "{{input.video?}}",
        "loop": "{{input.loop?}}",
        "niji": "{{input.niji?}}",
        "q": "{{input.q?}}",
        "s": "{{input.s?}}",
        "raw": "{{input.raw?}}",
        "p": "{{input.p?}}",
        "seed": "{{input.seed?}}",
        "extra_prompt": "{{input.extra_prompt?}}",
        "sref": "{{input.sref?}}",
        "sw": "{{input.sw?}}",
        "cref": "{{input.cref?}}",
        "cw": "{{input.cw?}}",
        "oref": "{{input.oref?}}",
        "ow": "{{input.ow?}}",
        "iws": "{{input.iws?}}",
        "no": "{{input.no?}}"
      },
      "payload": {
        "prompt": "{{input.prompt?}}",
        "images": "{{input.images?}}",
        "imgRatio": "{{input.imgRatio?}}",
        "videoRatio": "{{input.videoRatio?}}",
        "smarted": "{{input.smarted?}}",
        "systemPrompt": "{{input.systemPrompt?}}"
      }
    },
    pollIntervalMs: 3000,
    pollMaxIntervalMs: 15000,
  }),
  completion: mivoMessageCompletion("video"),
  rules: [
    {
      "fields": [
        "q"
      ],
      "text": "各模型版本支持的取值范围不同：--v 6.1: 0.5/1/2；--v 7.0: 1/2/4",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "q"
      ],
      "text": "仅在以下版本生效：--v 7.0、--v 6.1",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "q"
      ],
      "text": "画质取值以 enumByVersion 为准；不支持或冲突时采用默认画质",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "s"
      ],
      "text": "风格化强度 s，范围 0-1000",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "p"
      ],
      "text": "个性化 profile code，不带 --p 前缀",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "extra_prompt"
      ],
      "text": "补充提示词，不作为 CLI 参数",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "sref"
      ],
      "text": "仅在以下版本生效：--v 8.1、--v 7.0、--v 6.1",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "sref"
      ],
      "text": "风格参考远端 file ID",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "sw"
      ],
      "text": "仅在以下版本生效：--v 8.1、--v 7.0、--v 6.1",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "sw"
      ],
      "text": "风格参考权重，默认 100",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "cref"
      ],
      "text": "仅在以下版本生效：--v 6.1",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "cref"
      ],
      "text": "角色参考远端 file ID；V8 自动转为 Edit 参考图",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "cw"
      ],
      "text": "仅在以下版本生效：--v 6.1",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "cw"
      ],
      "text": "角色参考权重，默认 100",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "oref"
      ],
      "text": "仅在以下版本生效：--v 7.0",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "oref"
      ],
      "text": "全方位参考远端 file ID；V8 自动转为 Edit 参考图",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "ow"
      ],
      "text": "仅在以下版本生效：--v 7.0",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "ow"
      ],
      "text": "全方位参考权重，默认 100",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "iws"
      ],
      "text": "视频不支持参考图权重，不要传入 iws",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "no"
      ],
      "text": "负面提示词，后端映射为 --no",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "video.midjourney",
    "name": "Midjourney 视频",
    "kind": "generate",
    "mediaType": "video",
    "outputMediaType": "video",
    "execution": "message.create",
    "models": [
      {
        "modelType": "MJ",
        "enabledVersions": [
          "--v 8.1",
          "--v 7.0",
          "--v 6.1"
        ]
      }
    ]
  },
});

export default videoMidjourney;
