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
 * 能力：Tripo 高模转低模（tool.tripo-remesh）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const toolTripoRemesh = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "tool.tripo-remesh",
  version: "1",
  status: "experimental",
  tags: ["mivo","tool","model3d","generate","message-create","tripo3d"],
  description: "Tripo 高模转低模（Mivo 平台）：Tripo 模型减面与重拓扑，默认新版 v3.0，支持自动面数、三角面/四边面、同步展开 UV 和纹理烘焙。",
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
      "model_files": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "minItems": 1,
        "maxItems": 1,
        "default": []
      },
      "faceCount": {
        "description": "整数目标面数或 auto 自适应；规则：v3.0/smart:三角面500-20000、四边面500-10000，可用auto；basic:正整数，三角面至2000000、四边面至150000，不可用auto",
        "type": "integer",
        "enum": [
          "auto"
        ]
      },
      "face_limit": {
        "type": "integer",
        "exclusiveMinimum": 0
      },
      "bake": {
        "type": "boolean",
        "default": true
      },
      "quad": {
        "type": "boolean",
        "default": false
      },
      "retopo_algorithm": {
        "description": "basic=v1.0、smart=v2.0、v3.0=新版重拓扑",
        "type": "string",
        "enum": [
          "basic",
          "smart",
          "v3.0"
        ],
        "default": "v3.0"
      },
      "smart_uv": {
        "description": "仅 v3.0 支持，重拓扑同时展开 UV，不生成 UV 预览图",
        "type": "boolean",
        "default": false
      },
      "part_names": {
        "type": "array",
        "items": {
          "type": "string"
        }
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
      "modelType": "TRIPO3D",
      "role": "cli",
      "title": "生成模型",
      "action": "highpoly_to_lowpoly",
      "projectName": "",
      "messageType": "model3d",
      "payload": {
        "model_files": "{{input.model_files?}}",
        "faceCount": "{{input.faceCount?}}",
        "bake": "{{input.bake?}}",
        "quad": "{{input.quad?}}",
        "retopo_algorithm": "{{input.retopo_algorithm?}}",
        "smart_uv": "{{input.smart_uv?}}",
        "face_limit": "{{input.face_limit?}}",
        "part_names": "{{input.part_names?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("model3d"),
  rules: [
    {
      "text": "该动作不传 modelFormat；算法版本使用 payload.retopo_algorithm",
      "enforcedBy": "upstream"
    },
    {
      "text": "v3.0/smart 面数范围为三角面 500-20000、四边面 500-10000；支持 auto",
      "enforcedBy": "upstream"
    },
    {
      "text": "basic 必须指定整数面数，三角面上限 2000000、四边面上限 150000",
      "enforcedBy": "upstream"
    },
    {
      "text": "smart_uv 仅 v3.0 支持；basic 不支持 part_names 或纹理烘焙",
      "enforcedBy": "upstream"
    },
    {
      "text": "四边面输出为 FBX；auto 由上游自适应决定实际面数",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "faceCount"
      ],
      "text": "v3.0/smart:三角面500-20000、四边面500-10000，可用auto；basic:正整数，三角面至2000000、四边面至150000，不可用auto",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "tool.tripo-remesh",
    "name": "Tripo 高模转低模",
    "kind": "generate",
    "mediaType": "tool",
    "outputMediaType": "model3d",
    "execution": "message.create",
    "models": [
      {
        "modelType": "TRIPO3D",
        "enabledVersions": [
          "V3.0"
        ]
      }
    ]
  },
});

export default toolTripoRemesh;
