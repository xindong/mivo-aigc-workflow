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
 * 能力：混元 3D（model3d.hunyuan）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const model3dHunyuan = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "model3d.hunyuan",
  version: "1",
  status: "experimental",
  tags: ["mivo","model3d","generate","message-create","hunyuan3d"],
  description: "混元 3D（Mivo 平台）：混元 3D 3.1/3.0 文生、单图与多视图生 3D，支持白模、PBR 和目标面数控制；3.1 最多 8 视图，3.0 最多 4 视图且另支持 LowPoly。",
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
          "3.1",
          "V3.0"
        ],
        "default": "V3.0"
      },
      "prompt": {
        "description": "除非满足 /payload/images 非空，否则必填",
        "type": "string"
      },
      "images": {
        "description": "除非满足 /payload/prompt 存在，否则必填",
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 8,
        "default": []
      },
      "generateType": {
        "type": "string",
        "enum": [
          "WHITE",
          "PBR",
          "LOWPOLY"
        ],
        "default": "PBR"
      },
      "faceCount": {
        "type": "integer",
        "minimum": 3000,
        "maximum": 1500000,
        "default": 100000
      }
    }
  },
  output: mivoMessageOutputSchema("model3d"),
  policy: MIVO_DEFAULT_POLICY,
  execution: mivoExecution({
    operation: "message.create",
    chatSession: {
      "strategy": "createOrReuse",
      "target": "/chatSessionId",
      "type": "model3d"
    },
    body: {
      "chatSessionId": "{{input.chatSessionId?}}",
      "modelType": "HUNYUAN3D",
      "role": "cli",
      "title": "生成模型",
      "action": "generate_3d_model",
      "projectName": "",
      "messageType": "model3d",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "prompt": "{{input.prompt?}}",
        "images": "{{input.images?}}",
        "generateType": "{{input.generateType?}}",
        "faceCount": "{{input.faceCount?}}"
      }
    },
    pollIntervalMs: 3000,
    pollMaxIntervalMs: 15000,
  }),
  completion: mivoMessageCompletion("model3d"),
  rules: [
    {
      "text": "3.1 多视图顺序：front,left,right,back,top,bottom,left_front,right_front；允许尾部视角缺省",
      "enforcedBy": "upstream"
    },
    {
      "text": "3.0 多视图顺序：front,left,back,right",
      "enforcedBy": "upstream"
    },
    {
      "text": "3.1 不支持 LOWPOLY",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "prompt"
      ],
      "text": "除非满足 /payload/images 非空，否则该字段必填",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "images"
      ],
      "text": "各模型版本数量上限不同：3.1 最多 8 项；V3.0 最多 4 项",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "images"
      ],
      "text": "除非满足 /payload/prompt 存在，否则该字段必填",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "generateType"
      ],
      "text": "各模型版本支持的取值范围不同：3.1: WHITE/PBR；V3.0: WHITE/PBR/LOWPOLY",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "model3d.hunyuan",
    "name": "混元 3D",
    "kind": "generate",
    "mediaType": "model3d",
    "outputMediaType": "model3d",
    "execution": "message.create",
    "models": [
      {
        "modelType": "HUNYUAN3D",
        "enabledVersions": [
          "3.1",
          "V3.0"
        ]
      }
    ]
  },
});

export default model3dHunyuan;
