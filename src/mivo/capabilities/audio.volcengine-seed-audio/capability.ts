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
 * 能力：Seed Audio 1.0（audio.volcengine-seed-audio）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const audioVolcengineSeedAudio = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "audio.volcengine-seed-audio",
  version: "1",
  status: "experimental",
  tags: ["mivo","audio","generate","message-create","volcengine"],
  description: "Seed Audio 1.0（Mivo 平台）：Seed Audio 1.0 支持文本、参考音频、参考图片三种音频生成模式，可引用已有音色；支持多语言、语速/音量/音调控制，输出 WAV/MP3/PCM/OGG Opus。",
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
        "const": "SeedAudio_1_0",
        "default": "SeedAudio_1_0"
      },
      "prompt": {
        "type": "string",
        "minLength": 1,
        "maxLength": 3000,
        "default": ""
      },
      "generationMode": {
        "type": "string",
        "enum": [
          "text",
          "reference_audio",
          "reference_image"
        ],
        "default": "text"
      },
      "references": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "speaker": {
              "type": "string"
            },
            "audioClip": {
              "type": "string"
            }
          },
          "additionalProperties": false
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
      "images": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 1,
        "default": []
      },
      "speakerId": {
        "type": "string"
      },
      "audioFormat": {
        "type": "string",
        "enum": [
          "wav",
          "mp3",
          "pcm",
          "ogg_opus"
        ],
        "default": "wav"
      },
      "sampleRate": {
        "type": "integer",
        "default": 40000
      },
      "enableSubtitle": {
        "type": "boolean",
        "default": false
      },
      "speechRate": {
        "type": "integer",
        "minimum": -50,
        "maximum": 100,
        "default": 0
      },
      "loudnessRate": {
        "type": "integer",
        "minimum": -50,
        "maximum": 100,
        "default": 0
      },
      "pitchRate": {
        "type": "integer",
        "minimum": -12,
        "maximum": 12,
        "default": 0
      },
      "language": {
        "type": "string",
        "enum": [
          "zh",
          "en",
          "ja",
          "ko",
          "es-mx",
          "es",
          "de",
          "fr",
          "pt-br",
          "th",
          "vi",
          "ms",
          "fil",
          "it",
          "ru",
          "nl",
          "pl",
          "tr"
        ],
        "default": "zh"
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
      "modelType": "VOLCENGINE",
      "role": "cli",
      "title": "生成音频",
      "action": "generate_audio",
      "projectName": "",
      "messageType": "audio",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "prompt": "{{input.prompt?}}",
        "generationMode": "{{input.generationMode?}}",
        "references": "{{input.references?}}",
        "audio_clips": "{{input.audio_clips?}}",
        "images": "{{input.images?}}",
        "audioFormat": "{{input.audioFormat?}}",
        "sampleRate": "{{input.sampleRate?}}",
        "enableSubtitle": "{{input.enableSubtitle?}}",
        "speechRate": "{{input.speechRate?}}",
        "loudnessRate": "{{input.loudnessRate?}}",
        "pitchRate": "{{input.pitchRate?}}",
        "language": "{{input.language?}}",
        "speakerId": "{{input.speakerId?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("audio"),
  rules: [
    {
      "text": "text、reference_audio、reference_image 三种模式的素材不能混用",
      "enforcedBy": "upstream"
    },
    {
      "text": "参考音频最多 3 个；参考图片最多 1 张",
      "enforcedBy": "upstream"
    },
    {
      "text": "音频最长 120 秒，计费以 original_duration 为准",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "audio.volcengine-seed-audio",
    "name": "Seed Audio 1.0",
    "kind": "generate",
    "mediaType": "audio",
    "outputMediaType": "audio",
    "execution": "message.create",
    "models": [
      {
        "modelType": "VOLCENGINE",
        "enabledVersions": [
          "SeedAudio_1_0"
        ]
      }
    ]
  },
});

export default audioVolcengineSeedAudio;
