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
 * 能力：ElevenLabs 自定义音色预览（audio.elevenlabs-voice-design）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const audioElevenlabsVoiceDesign = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "audio.elevenlabs-voice-design",
  version: "1",
  status: "experimental",
  tags: ["mivo","audio","generate","message-create","elevenlabs"],
  description: "ElevenLabs 自定义音色预览（Mivo 平台）：根据文字描述设计音色并生成试听预览，可调描述引导强度与响度；用于音色设计，不是按指定文本配音的普通 TTS。",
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
        "const": "eleven_ttv_v3",
        "default": "eleven_ttv_v3"
      },
      "prompt": {
        "type": "string",
        "minLength": 20,
        "maxLength": 1000,
        "default": ""
      },
      "taskType": {
        "type": "string",
        "const": "generate_voice",
        "default": "generate_voice"
      },
      "guidanceScale": {
        "type": "number",
        "minimum": 0,
        "maximum": 100,
        "default": 50
      },
      "loudness": {
        "type": "number",
        "minimum": -1,
        "maximum": 1,
        "default": 0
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
      "title": "生成音色",
      "action": "generate_voice",
      "projectName": "",
      "messageType": "audio",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "prompt": "{{input.prompt?}}",
        "taskType": "{{input.taskType?}}",
        "guidanceScale": "{{input.guidanceScale?}}",
        "loudness": "{{input.loudness?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("audio"),
  rules: [
    {
      "text": "只传 prompt；不能传 text 或 voiceDescription",
      "enforcedBy": "upstream"
    },
    {
      "text": "该能力生成音色预览，不是普通 TTS",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "audio.elevenlabs-voice-design",
    "name": "ElevenLabs 自定义音色预览",
    "kind": "generate",
    "mediaType": "audio",
    "outputMediaType": "audio",
    "execution": "message.create",
    "models": [
      {
        "modelType": "ELEVENLABS",
        "enabledVersions": [
          "eleven_ttv_v3"
        ]
      }
    ]
  },
});

export default audioElevenlabsVoiceDesign;
