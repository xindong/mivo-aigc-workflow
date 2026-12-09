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
 * 能力：Rodin Gen 2.5（model3d.rodin-2.5）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const model3dRodin25 = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "model3d.rodin-2.5",
  version: "1",
  status: "experimental",
  tags: ["mivo","model3d","generate","message-create","rodin"],
  description: "Rodin Gen 2.5（Mivo 平台）：默认 Rodin Gen 2.5 文生/图生 3D，最多 5 张参考图；支持 PBR、着色或白模、三角面/四边面与目标面数控制，以及高清纹理和纹理去光照。",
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
          "Gen-2.5-Extreme-Low",
          "Gen-2.5-Low",
          "Gen-2.5-Medium",
          "Gen-2.5-High",
          "Gen-2.5-Extreme-High"
        ],
        "default": "Gen-2.5-Medium"
      },
      "prompt": {
        "description": "除非满足 /payload/images 非空，否则必填",
        "type": "string",
        "default": ""
      },
      "images": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 5,
        "default": []
      },
      "generateType": {
        "type": "string",
        "enum": [
          "WHITE",
          "None",
          "PBR",
          "Shaded",
          "All"
        ],
        "default": "PBR"
      },
      "faceCount": {
        "type": "integer",
        "minimum": 500,
        "maximum": 2000000,
        "default": 150000
      },
      "quad": {
        "type": "boolean",
        "default": true
      },
      "geometry_file_format": {
        "type": "string",
        "enum": [
          "glb",
          "usdz",
          "fbx",
          "obj",
          "stl"
        ],
        "default": "glb"
      },
      "texture_mode": {
        "type": "string",
        "enum": [
          "legacy",
          "medium",
          "high"
        ],
        "default": "medium"
      },
      "geometry_instruct_mode": {
        "type": "string",
        "enum": [
          "faithful",
          "creative"
        ],
        "default": "faithful"
      },
      "hd_texture": {
        "type": "boolean",
        "default": false
      },
      "texture_delight": {
        "type": "boolean",
        "default": false
      },
      "preview_render": {
        "type": "boolean",
        "default": true
      },
      "is_micro": {
        "description": "适用版本：Gen-2.5-Extreme-High；服务端默认值：false",
        "type": "boolean"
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
      "modelType": "RODIN",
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
        "faceCount": "{{input.faceCount?}}",
        "quad": "{{input.quad?}}",
        "geometry_file_format": "{{input.geometry_file_format?}}",
        "texture_mode": "{{input.texture_mode?}}",
        "geometry_instruct_mode": "{{input.geometry_instruct_mode?}}",
        "hd_texture": "{{input.hd_texture?}}",
        "texture_delight": "{{input.texture_delight?}}",
        "preview_render": "{{input.preview_render?}}",
        "is_micro": "{{input.is_micro?}}"
      }
    },
    pollIntervalMs: 3000,
    pollMaxIntervalMs: 15000,
  }),
  completion: mivoMessageCompletion("model3d"),
  rules: [
    {
      "text": "Web 四边面最大 200000；High/Extreme-High 三角面最大 2000000；其余三角面最大 1000000",
      "enforcedBy": "upstream"
    },
    {
      "text": "is_micro 仅 Extreme-High",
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
        "is_micro"
      ],
      "text": "仅在以下版本生效：Gen-2.5-Extreme-High",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "model3d.rodin-2.5",
    "name": "Rodin Gen 2.5",
    "kind": "generate",
    "mediaType": "model3d",
    "outputMediaType": "model3d",
    "execution": "message.create",
    "models": [
      {
        "modelType": "RODIN",
        "enabledVersions": [
          "Gen-2.5-Extreme-Low",
          "Gen-2.5-Low",
          "Gen-2.5-Medium",
          "Gen-2.5-High",
          "Gen-2.5-Extreme-High"
        ]
      }
    ]
  },
});

export default model3dRodin25;
