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
 * 能力：Hyper3D Gen2（model3d.hyper3d-gen2）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const model3dHyper3dGen2 = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "model3d.hyper3d-gen2",
  version: "1",
  status: "experimental",
  tags: ["mivo","model3d","generate","message-create","ark"],
  description: "Hyper3D Gen2（Mivo 平台）：ARK Hyper3D Gen2 文生或最多 5 张参考图生 3D，支持 PBR/白模、目标面数控制，可输出 GLB/OBJ/USDZ/FBX/STL；参考图仅 JPG/JPEG/PNG。",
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
        "const": "Hyper3D_Gen2",
        "default": "Hyper3D_Gen2"
      },
      "prompt": {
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
        "description": "3D 材质 / 生成类型。",
        "type": "string",
        "enum": [
          "PBR",
          "WHITE"
        ],
        "default": "PBR"
      },
      "faceCount": {
        "type": "integer",
        "minimum": 500,
        "maximum": 1000000,
        "default": 150000
      },
      "fileformat": {
        "type": "string",
        "enum": [
          "glb",
          "obj",
          "usdz",
          "fbx",
          "stl"
        ],
        "default": "glb"
      },
      "credentialSource": {
        "description": "平台钥或个人钥。",
        "type": "string",
        "enum": [
          "platform",
          "personal"
        ],
        "default": "platform"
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
        "prompt": "{{input.prompt?}}",
        "images": "{{input.images?}}",
        "generateType": "{{input.generateType?}}",
        "faceCount": "{{input.faceCount?}}",
        "fileformat": "{{input.fileformat?}}",
        "credentialSource": "{{input.credentialSource?}}",
        "imageUrl": "{{input.imageUrl?}}"
      }
    },
    pollIntervalMs: 3000,
    pollMaxIntervalMs: 15000,
  }),
  completion: mivoMessageCompletion("model3d"),
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "model3d.hyper3d-gen2",
    "name": "Hyper3D Gen2",
    "kind": "generate",
    "mediaType": "model3d",
    "outputMediaType": "model3d",
    "execution": "message.create",
    "models": [
      {
        "modelType": "ARK",
        "enabledVersions": [
          "Hyper3D_Gen2"
        ]
      }
    ]
  },
});

export default model3dHyper3dGen2;
