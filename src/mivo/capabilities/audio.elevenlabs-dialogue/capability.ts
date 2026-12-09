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
 * 能力：ElevenLabs 对话与配音（audio.elevenlabs-dialogue）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const audioElevenlabsDialogue = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "audio.elevenlabs-dialogue",
  version: "1",
  status: "experimental",
  tags: ["mivo","audio","generate","message-create","elevenlabs"],
  description: "ElevenLabs 对话与配音（Mivo 平台）：默认 ElevenLabs v3 配音，支持多段文本、最多 10 个不同音色和 1–2 个结果变体；可在文本中嵌入情绪、语气和停顿标签，生成多说话人对白。",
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
        "const": "eleven_v3",
        "default": "eleven_v3"
      },
      "n": {
        "type": "integer",
        "minimum": 1,
        "maximum": 2,
        "default": 2
      },
      "taskType": {
        "type": "string",
        "const": "generate_dialogue",
        "default": "generate_dialogue"
      },
      "languageCode": {
        "type": "string",
        "default": "zh"
      },
      "inputs": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "text": {
              "type": "string"
            },
            "voiceId": {
              "type": "string"
            }
          },
          "required": [
            "text",
            "voiceId"
          ],
          "additionalProperties": false
        },
        "minItems": 1,
        "default": [
          {
            "text": "",
            "voiceId": "pU9NaAwkoR3v0Mrg3uKz"
          }
        ]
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
      "title": "生成配音",
      "action": "generate_dialogue",
      "projectName": "",
      "messageType": "audio",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "n": "{{input.n?}}",
        "taskType": "{{input.taskType?}}",
        "languageCode": "{{input.languageCode?}}",
        "inputs": "{{input.inputs?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("audio"),
  rules: [
    {
      "text": "inputs 每项的 text 和 voiceId 都必须非空",
      "enforcedBy": "upstream"
    },
    {
      "text": "text 可直接嵌入 [token] 情绪标签；每个 input 最多 3 个，只使用 emotionTags 声明的 token",
      "enforcedBy": "upstream"
    },
    {
      "text": "标签应插在希望情绪、动作或停顿生效的位置，例如：[happy]你好、[whispers]别出声、等等。[long pause]继续",
      "enforcedBy": "upstream"
    },
    {
      "text": "用户未提出情绪或节奏要求时不要机械添加标签",
      "enforcedBy": "upstream"
    },
    {
      "text": "已知音色是 Agent 可直接使用的稳定集合；Web 端还可动态加载更多音色",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "audio.elevenlabs-dialogue",
    "name": "ElevenLabs 对话与配音",
    "kind": "generate",
    "mediaType": "audio",
    "outputMediaType": "audio",
    "execution": "message.create",
    "models": [
      {
        "modelType": "ELEVENLABS",
        "enabledVersions": [
          "eleven_v3"
        ]
      }
    ]
  },
});

export default audioElevenlabsDialogue;
