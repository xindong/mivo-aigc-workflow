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
 * 能力：Suno 音乐与歌词（audio.suno）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const audioSuno = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "audio.suno",
  version: "1",
  status: "experimental",
  tags: ["mivo","audio","generate","message-create","suno"],
  description: "Suno 音乐与歌词（Mivo 平台）：Suno V6 系列支持快速生成和高级创作；旧版本任务仍可轮询执行，独立歌词生成保持兼容",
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
          "V6",
          "V6_MINI",
          "V6_WILD"
        ],
        "default": "V6"
      },
      "prompt": {
        "description": "规则：快速模式为描述；generate_lyrics 为歌词主题",
        "type": "string",
        "maxLength": 5000,
        "default": ""
      },
      "duration": {
        "type": "integer",
        "minimum": 10,
        "maximum": 360
      },
      "taskType": {
        "type": "string",
        "enum": [
          "generate_music",
          "generate_lyrics"
        ],
        "default": "generate_music"
      },
      "customMode": {
        "type": "boolean",
        "default": false
      },
      "instrumental": {
        "type": "boolean",
        "default": false
      },
      "lyrics": {
        "type": "string",
        "maxLength": 5000
      },
      "style": {
        "description": "条件必填：customMode=true",
        "type": "string"
      },
      "title": {
        "type": "string",
        "maxLength": 80
      },
      "negativeTags": {
        "type": "string"
      },
      "vocalGender": {
        "type": "string",
        "enum": [
          "m",
          "f"
        ]
      },
      "personaId": {
        "type": "string"
      },
      "personaModel": {
        "type": "string"
      },
      "styleWeight": {
        "type": "number",
        "minimum": 0,
        "maximum": 1,
        "multipleOf": 0.01
      },
      "weirdnessConstraint": {
        "type": "number",
        "minimum": 0,
        "maximum": 1,
        "multipleOf": 0.01
      },
      "audioWeight": {
        "type": "number",
        "minimum": 0,
        "maximum": 1,
        "multipleOf": 0.01
      },
      "variety": {
        "type": "integer",
        "minimum": 0,
        "maximum": 4
      },
      "imageFileIds": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "default": []
      },
      "videoFileIds": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "default": []
      },
      "audioFileIds": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "default": []
      },
      "midiFileIds": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "default": []
      },
      "callBackUrl": {
        "type": "string"
      },
      "action": {
        "type": "string",
        "enum": [
          "generate_music",
          "generate_lyrics"
        ],
        "default": "generate_music"
      }
    }
  },
  output: mivoMessageOutputSchema("audio"),
  policy: MIVO_DEFAULT_POLICY,
  execution: mivoExecution({
    operation: "message.create",
    chatSession: {
      "strategy": "createOrReuse",
      "target": "/chatSessionId",
      "type": "audio"
    },
    body: {
      "chatSessionId": "{{input.chatSessionId?}}",
      "modelType": "SUNO",
      "role": "cli",
      "title": "生成音乐",
      "action": "{{input.action?}}",
      "projectName": "",
      "messageType": "audio",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "prompt": "{{input.prompt?}}",
        "taskType": "{{input.taskType?}}",
        "customMode": "{{input.customMode?}}",
        "instrumental": "{{input.instrumental?}}",
        "imageFileIds": "{{input.imageFileIds?}}",
        "videoFileIds": "{{input.videoFileIds?}}",
        "audioFileIds": "{{input.audioFileIds?}}",
        "midiFileIds": "{{input.midiFileIds?}}",
        "duration": "{{input.duration?}}",
        "lyrics": "{{input.lyrics?}}",
        "style": "{{input.style?}}",
        "title": "{{input.title?}}",
        "negativeTags": "{{input.negativeTags?}}",
        "vocalGender": "{{input.vocalGender?}}",
        "personaId": "{{input.personaId?}}",
        "personaModel": "{{input.personaModel?}}",
        "styleWeight": "{{input.styleWeight?}}",
        "weirdnessConstraint": "{{input.weirdnessConstraint?}}",
        "audioWeight": "{{input.audioWeight?}}",
        "variety": "{{input.variety?}}",
        "callBackUrl": "{{input.callBackUrl?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("audio"),
  rules: [
    {
      "text": "快速生成至少需要曲风或参考素材",
      "enforcedBy": "upstream"
    },
    {
      "text": "高级创作至少需要风格、歌词或排除风格之一",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "prompt"
      ],
      "text": "快速模式为描述；generate_lyrics 为歌词主题",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "style"
      ],
      "text": "条件必填：customMode=true",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "audio.suno",
    "name": "Suno 音乐与歌词",
    "kind": "generate",
    "mediaType": "audio",
    "outputMediaType": "audio",
    "execution": "message.create",
    "models": [
      {
        "modelType": "SUNO",
        "enabledVersions": [
          "V6",
          "V6_MINI",
          "V6_WILD"
        ]
      }
    ]
  },
});

export default audioSuno;
