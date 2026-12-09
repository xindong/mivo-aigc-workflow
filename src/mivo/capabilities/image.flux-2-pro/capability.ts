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
 * 能力：FLUX.2 Pro（image.flux-2-pro）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const imageFlux2Pro = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "image.flux-2-pro",
  version: "1",
  status: "experimental",
  tags: ["mivo","image","generate","message-create","flux"],
  description: "FLUX.2 Pro（Mivo 平台）：FLUX.2 Pro 文生图和最多 8 张参考图编辑，支持自定义尺寸。",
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
        "const": "flux-2-pro",
        "default": "flux-2-pro"
      },
      "prompt": {
        "type": "string",
        "minLength": 1,
        "default": ""
      },
      "images": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 8,
        "default": []
      },
      "imgRatio": {
        "type": "string",
        "default": "1:1"
      },
      "resolution": {
        "type": "string",
        "enum": [
          "512",
          "1K",
          "2K",
          "3K",
          "4K"
        ],
        "default": "2K"
      },
      "n": {
        "type": "integer",
        "enum": [
          1,
          2,
          4
        ],
        "default": 1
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
      "seeds": {
        "description": "规则：传入时数量必须与 n 一致；省略则由服务端生成",
        "type": "array",
        "items": {
          "type": "integer"
        },
        "maxItems": 4
      },
      "prompt_upsampling": {
        "type": "boolean",
        "default": true
      },
      "safety_tolerance": {
        "type": "integer",
        "minimum": 0,
        "maximum": 6,
        "default": 5
      },
      "output_format": {
        "type": "string",
        "enum": [
          "png",
          "jpeg"
        ],
        "default": "png"
      },
      "action": {
        "description": "规则：无参考图用 imagine/generate；有参考图用 modal/edit;imgPrompt=指令编辑(基于参考图的新提示词生成)",
        "type": "string",
        "enum": [
          "imagine",
          "modal",
          "generate",
          "edit",
          "imgPrompt"
        ],
        "default": "imagine"
      }
    }
  },
  output: mivoMessageOutputSchema("image"),
  policy: MIVO_DEFAULT_POLICY,
  execution: mivoExecution({
    operation: "message.create",
    chatSession: {
      "strategy": "createOrReuse",
      "target": "/chatSessionId",
      "type": "freeform"
    },
    body: {
      "chatSessionId": "{{input.chatSessionId?}}",
      "modelType": "FLUX",
      "role": "cli",
      "title": "生成图片",
      "action": "{{input.action?}}",
      "projectName": "",
      "messageType": "image",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "prompt": "{{input.prompt?}}",
        "images": "{{input.images?}}",
        "imgRatio": "{{input.imgRatio?}}",
        "resolution": "{{input.resolution?}}",
        "n": "{{input.n?}}",
        "credentialSource": "{{input.credentialSource?}}",
        "seeds": "{{input.seeds?}}",
        "prompt_upsampling": "{{input.prompt_upsampling?}}",
        "safety_tolerance": "{{input.safety_tolerance?}}",
        "output_format": "{{input.output_format?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("image"),
  rules: [
    {
      "text": "自定义尺寸单边 512~6336，总像素不超过 4096*4096",
      "enforcedBy": "upstream"
    },
    {
      "text": "图像编辑至少一张参考图且只使用同一 body 协议",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "seeds"
      ],
      "text": "传入时数量必须与 n 一致；省略则由服务端生成",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "action"
      ],
      "text": "无参考图用 imagine/generate；有参考图用 modal/edit;imgPrompt=指令编辑(基于参考图的新提示词生成)",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "image.flux-2-pro",
    "name": "FLUX.2 Pro",
    "kind": "generate",
    "mediaType": "image",
    "outputMediaType": "image",
    "execution": "message.create",
    "models": [
      {
        "modelType": "FLUX",
        "enabledVersions": [
          "flux-2-pro"
        ]
      }
    ]
  },
});

export default imageFlux2Pro;
