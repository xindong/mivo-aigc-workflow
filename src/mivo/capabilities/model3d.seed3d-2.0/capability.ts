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
 * 能力：Seed3D 2.0（model3d.seed3d-2.0）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const model3dSeed3d20 = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "model3d.seed3d-2.0",
  version: "1",
  status: "experimental",
  tags: ["mivo","model3d","generate","message-create","ark"],
  description: "Seed3D 2.0（Mivo 平台）：ARK Seed3D 2.0 单图生 3D，支持低/中/高几何细分档位，输入 JPG/JPEG/PNG/WebP/BMP，可输出 GLB/OBJ/USD/USDZ。",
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
        "const": "Seed3D_2_0",
        "default": "Seed3D_2_0"
      },
      "images": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "minItems": 1,
        "maxItems": 1,
        "default": []
      },
      "faceCount": {
        "description": "规则：支持 low/medium/high 档位；兼容整数面数并自动映射档位",
        "type": "string",
        "default": "medium"
      },
      "fileformat": {
        "type": "string",
        "enum": [
          "glb",
          "obj",
          "usd",
          "usdz"
        ],
        "default": "glb"
      },
      "subdivisionlevel": {
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high"
        ],
        "default": "medium"
      },
      "imageUrl": {
        "type": "string"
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
      "modelType": "ARK",
      "role": "cli",
      "title": "生成模型",
      "action": "generate_3d_model",
      "projectName": "",
      "messageType": "model3d",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "images": "{{input.images?}}",
        "faceCount": "{{input.faceCount?}}",
        "fileformat": "{{input.fileformat?}}",
        "subdivisionlevel": "{{input.subdivisionlevel?}}",
        "imageUrl": "{{input.imageUrl?}}"
      }
    },
    pollIntervalMs: 3000,
    pollMaxIntervalMs: 15000,
  }),
  completion: mivoMessageCompletion("model3d"),
  rules: [
    {
      "fields": [
        "faceCount"
      ],
      "text": "支持 low/medium/high 档位；兼容整数面数并自动映射档位",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "model3d.seed3d-2.0",
    "name": "Seed3D 2.0",
    "kind": "generate",
    "mediaType": "model3d",
    "outputMediaType": "model3d",
    "execution": "message.create",
    "models": [
      {
        "modelType": "ARK",
        "enabledVersions": [
          "Seed3D_2_0"
        ]
      }
    ]
  },
});

export default model3dSeed3d20;
