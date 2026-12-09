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
 * 能力：MiniMax H3 视频高清再生成（video.minimax-h3-upscale）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const videoMinimaxH3Upscale = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "video.minimax-h3-upscale",
  version: "1",
  status: "experimental",
  tags: ["mivo","video","generate","message-create","minimax"],
  description: "MiniMax H3 视频高清再生成（Mivo 平台）：将已完成的 MiniMax H3 768P 视频按源消息重新生成 2K 高清版本。",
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
        "const": "MiniMax-H3",
        "default": "MiniMax-H3"
      },
      "sourceMessageId": {
        "description": "当前用户已完成的 MiniMax H3 768P 源消息 ID",
        "type": "string",
        "default": ""
      },
      "action": {
        "type": "string",
        "const": "regenerate_video",
        "default": "regenerate_video"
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
      "modelType": "MINIMAX",
      "role": "cli",
      "title": "视频高清再生成",
      "action": "{{input.action?}}",
      "projectName": "",
      "messageType": "video",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "sourceMessageId": "{{input.sourceMessageId?}}"
      }
    },
    pollIntervalMs: 3000,
    pollMaxIntervalMs: 15000,
  }),
  completion: mivoMessageCompletion("video"),
  rules: [
    {
      "text": "源消息必须属于当前用户且对应已完成的 MiniMax H3 768P 任务",
      "enforcedBy": "upstream"
    },
    {
      "text": "2K 高清版本不能再次高清再生成；同一源消息只能创建一个高清任务",
      "enforcedBy": "upstream"
    },
    {
      "text": "优先使用 7 天内保留的上游任务 ID，过期时服务端使用源视频文件",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "video.minimax-h3-upscale",
    "name": "MiniMax H3 视频高清再生成",
    "kind": "generate",
    "mediaType": "video",
    "outputMediaType": "video",
    "execution": "message.create",
    "models": [
      {
        "modelType": "MINIMAX",
        "enabledVersions": [
          "MiniMax-H3"
        ]
      }
    ]
  },
});

export default videoMinimaxH3Upscale;
