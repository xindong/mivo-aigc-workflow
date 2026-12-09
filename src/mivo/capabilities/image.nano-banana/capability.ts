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
 * 能力：Nano Banana（image.nano-banana）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const imageNanoBanana = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "image.nano-banana",
  version: "1",
  status: "experimental",
  tags: ["mivo","image","generate","message-create","nanobanana"],
  description: "Nano Banana（Mivo 平台）：默认 Nano Banana 3，另支持 Nano Banana 2.1、Pro/Flash 文生图与参考图编辑；2.1/3 支持图片、视频、PDF、文本和 YouTube 有序混合引用及蒙版局部重绘；Flash 支持自定义尺寸和超宽/超长比例，分辨率与参考素材上限按版本区分。",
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
        "description": "Nano 图片消息版本。",
        "type": "string",
        "enum": [
          "GEMINI_3_PRO_IMAGE",
          "GEMINI_3_1_FLASH_IMAGE",
          "GEMINI_NANO_BANANA_2_1",
          "GEMINI_NANO_BANANA_3"
        ],
        "default": "GEMINI_NANO_BANANA_3"
      },
      "prompt": {
        "description": "规则：Flash 自定义尺寸时同时在末尾追加 --size W*H",
        "type": "string",
        "default": ""
      },
      "images": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 14,
        "default": []
      },
      "imgRatio": {
        "description": "规则：Pro 用比例；Flash 自定义尺寸用 W:H",
        "type": "string",
        "enum": [
          "1:1",
          "2:3",
          "3:2",
          "3:4",
          "4:3",
          "9:16",
          "16:9",
          "21:9",
          "5:4",
          "4:5",
          "1:4",
          "4:1",
          "1:8",
          "8:1"
        ],
        "default": "1:1"
      },
      "resolution": {
        "type": "string",
        "enum": [
          "1K",
          "2K",
          "4K",
          "512",
          "8K"
        ],
        "default": "2K"
      },
      "n": {
        "description": "规则：可用数量受版本、分辨率和个人 Key 组合限制",
        "type": "integer",
        "minimum": 1,
        "maximum": 4,
        "default": 1
      },
      "credentialSource": {
        "description": "平台钥或个人钥。；服务端默认值：\"platform\"",
        "type": "string",
        "enum": [
          "platform",
          "personal"
        ]
      },
      "references": {
        "description": "规则：2.1 有序多模态引用；与 images 二选一；适用版本：GEMINI_NANO_BANANA_2_1 / GEMINI_NANO_BANANA_3；支持类型：image, video, pdf, txt, youtube；支持图片格式：image/png, image/jpeg, image/webp, image/heic, image/heif；单张图片上限：30MB；单个视频上限：15MB；服务端默认值：[]",
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "type": {
              "type": "string",
              "enum": [
                "image",
                "video",
                "pdf",
                "txt",
                "youtube"
              ]
            },
            "fileId": {
              "type": "string",
              "pattern": "^[0-9a-fA-F]{24}$"
            },
            "url": {
              "type": "string"
            }
          },
          "required": [
            "type"
          ],
          "additionalProperties": false
        },
        "maxItems": 77
      },
      "thinkingLevel": {
        "type": "string",
        "enum": [
          "minimal",
          "medium",
          "high"
        ],
        "default": "medium"
      },
      "enableSearch": {
        "type": "boolean",
        "default": false
      },
      "inpaintMaskFileId": {
        "description": "规则：局部重绘蒙版文件 ID；references 必须依次为原图和黑白蒙版；适用版本：GEMINI_NANO_BANANA_2_1 / GEMINI_NANO_BANANA_3",
        "type": "string",
        "pattern": "^[0-9a-fA-F]{24}$"
      },
      "outputType": {
        "description": "规则：仅 Nano Banana 3：default 普通图片；transparent 透明背景 PNG，可使用图片参考；svg 可编辑矢量图（附 PNG 预览），仅文生图且 n=1；非 default 仅平台 Key；适用版本：GEMINI_NANO_BANANA_3；服务端默认值：\"default\"",
        "type": "string",
        "enum": [
          "default",
          "transparent",
          "svg"
        ]
      },
      "negative_prompt": {
        "type": "string"
      },
      "provider": {
        "type": "string",
        "enum": [
          "genai",
          "minimax",
          "baidu"
        ]
      },
      "action": {
        "description": "规则：无参考图用 imagine；有参考图用 modal;imgPrompt=指令编辑(基于参考图的新提示词生成)",
        "type": "string",
        "enum": [
          "imagine",
          "modal",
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
      "modelType": "NANOBANANA",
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
        "thinkingLevel": "{{input.thinkingLevel?}}",
        "enableSearch": "{{input.enableSearch?}}",
        "outputType": "{{input.outputType?}}",
        "credentialSource": "{{input.credentialSource?}}",
        "references": "{{input.references?}}",
        "inpaintMaskFileId": "{{input.inpaintMaskFileId?}}",
        "negative_prompt": "{{input.negative_prompt?}}",
        "provider": "{{input.provider?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("image"),
  rules: [
    {
      "text": "Pro 平台 4K 仅 n=1、2K 为 n=1/2；个人 Key 的 2K/4K 可 n=1/2/4",
      "enforcedBy": "upstream"
    },
    {
      "text": "Flash 的 512/1K/2K 可 n=1/2/4",
      "enforcedBy": "upstream"
    },
    {
      "text": "Pro/Flash 最多 10 张参考图；自定义边长需符合服务端模型限制",
      "enforcedBy": "upstream"
    },
    {
      "text": "2.1/3 最多 14 张 PNG/JPEG/WEBP/HEIC/HEIF，单张≤30MB；n=1/2/4，1K/2K/4K，标准比例；不支持自定义尺寸",
      "enforcedBy": "upstream"
    },
    {
      "text": "2.1/3 可使用有序多模态 references，或兼容 images；二者不可同时提交",
      "enforcedBy": "upstream"
    },
    {
      "text": "references 支持图片、视频、PDF、TXT 和单条 YouTube 视频链接",
      "enforcedBy": "upstream"
    },
    {
      "text": "2.1/3 使用 generate_content；素材按顺序传入，不支持 interaction 会话或模型降级",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "prompt"
      ],
      "text": "Flash 自定义尺寸时同时在末尾追加 --size W*H",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "images"
      ],
      "text": "各模型版本数量上限不同：GEMINI_3_PRO_IMAGE 最多 10 项；GEMINI_3_1_FLASH_IMAGE 最多 10 项；GEMINI_NANO_BANANA_2_1 最多 14 项；GEMINI_NANO_BANANA_3 最多 14 项",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "imgRatio"
      ],
      "text": "各模型版本支持的取值范围不同：GEMINI_NANO_BANANA_2_1: 1:1/2:3/3:2/3:4/4:3/9:16/16:9/21:9/5:4/4:5/1:4/4:1/1:8/8:1",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "imgRatio"
      ],
      "text": "Pro 用比例；Flash 自定义尺寸用 W:H",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "resolution"
      ],
      "text": "各模型版本支持的取值范围不同：GEMINI_3_PRO_IMAGE: 1K/2K/4K；GEMINI_3_1_FLASH_IMAGE: 512/1K/2K；GEMINI_NANO_BANANA_2_1: 1K/2K/4K；GEMINI_NANO_BANANA_3: 1K/2K/4K/8K",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "n"
      ],
      "text": "可用数量受版本、分辨率和个人 Key 组合限制",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "references"
      ],
      "text": "仅在以下版本生效：GEMINI_NANO_BANANA_2_1、GEMINI_NANO_BANANA_3",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "references"
      ],
      "text": "2.1 有序多模态引用；与 images 二选一",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "inpaintMaskFileId"
      ],
      "text": "仅在以下版本生效：GEMINI_NANO_BANANA_2_1、GEMINI_NANO_BANANA_3",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "inpaintMaskFileId"
      ],
      "text": "局部重绘蒙版文件 ID；references 必须依次为原图和黑白蒙版",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "outputType"
      ],
      "text": "仅在以下版本生效：GEMINI_NANO_BANANA_3",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "outputType"
      ],
      "text": "仅 Nano Banana 3：default 普通图片；transparent 透明背景 PNG，可使用图片参考；svg 可编辑矢量图（附 PNG 预览），仅文生图且 n=1；非 default 仅平台 Key",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "action"
      ],
      "text": "无参考图用 imagine；有参考图用 modal;imgPrompt=指令编辑(基于参考图的新提示词生成)",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "image.nano-banana",
    "name": "Nano Banana",
    "kind": "generate",
    "mediaType": "image",
    "outputMediaType": "image",
    "execution": "message.create",
    "models": [
      {
        "modelType": "NANOBANANA",
        "enabledVersions": [
          "GEMINI_3_PRO_IMAGE",
          "GEMINI_3_1_FLASH_IMAGE",
          "GEMINI_NANO_BANANA_2_1",
          "GEMINI_NANO_BANANA_3"
        ]
      }
    ]
  },
});

export default imageNanoBanana;
