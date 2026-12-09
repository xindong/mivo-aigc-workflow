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
 * 能力：ElevenLabs 音效（audio.elevenlabs-sound-effect）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const audioElevenlabsSoundEffect = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "audio.elevenlabs-sound-effect",
  version: "1",
  status: "experimental",
  tags: ["mivo","audio","generate","message-create","elevenlabs"],
  description: "ElevenLabs 音效（Mivo 平台）：根据文本生成环境声、拟音等音效，支持 0.5–30 秒时长、循环和 1–2 个结果变体；可调提示词影响力，并可由服务端尝试将提示词翻译为英文。",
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
        "const": "eleven_text_to_sound_v2",
        "default": "eleven_text_to_sound_v2"
      },
      "prompt": {
        "type": "string",
        "default": ""
      },
      "duration": {
        "description": "规则：省略时由模型自动决定",
        "type": "number",
        "minimum": 0.5,
        "maximum": 30,
        "default": 5
      },
      "n": {
        "type": "integer",
        "minimum": 1,
        "maximum": 2,
        "default": 2
      },
      "taskType": {
        "type": "string",
        "const": "generate_sound_effect",
        "default": "generate_sound_effect"
      },
      "smartPrompt": {
        "description": "规则：为 true 时服务端尝试将提示词翻译为英文",
        "type": "boolean",
        "default": true
      },
      "promptInfluence": {
        "type": "number",
        "minimum": 0,
        "maximum": 1,
        "default": 0.3
      },
      "loop": {
        "type": "boolean",
        "default": false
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
      "modelType": "ELEVENLABS",
      "role": "cli",
      "title": "生成音效",
      "action": "generate_sound_effect",
      "projectName": "",
      "messageType": "audio",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "prompt": "{{input.prompt?}}",
        "duration": "{{input.duration?}}",
        "n": "{{input.n?}}",
        "taskType": "{{input.taskType?}}",
        "smartPrompt": "{{input.smartPrompt?}}",
        "promptInfluence": "{{input.promptInfluence?}}",
        "loop": "{{input.loop?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("audio"),
  rules: [
    {
      "text": "不要传 text 字段，只使用 prompt",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "duration"
      ],
      "text": "省略时由模型自动决定",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "smartPrompt"
      ],
      "text": "为 true 时服务端尝试将提示词翻译为英文",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "audio.elevenlabs-sound-effect",
    "name": "ElevenLabs 音效",
    "kind": "generate",
    "mediaType": "audio",
    "outputMediaType": "audio",
    "execution": "message.create",
    "models": [
      {
        "modelType": "ELEVENLABS",
        "enabledVersions": [
          "eleven_text_to_sound_v2"
        ]
      }
    ]
  },
});

export default audioElevenlabsSoundEffect;
