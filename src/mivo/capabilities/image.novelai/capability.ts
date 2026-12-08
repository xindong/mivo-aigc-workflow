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
 * 能力：NovelAI（image.novelai）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const imageNovelai = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "image.novelai",
  version: "1",
  status: "experimental",
  tags: ["mivo","image","generate","message-create","novelai"],
  description: "NovelAI（Mivo 平台）：NovelAI V4.5/V5 Curated/Full 动漫与 Furry 文生图/图生图，支持独立角色提示词与位置控制；V5 最多 32 个角色并支持透明背景，V4.5 最多 6 个角色并支持 Variety+ 与精确参考（Precise Reference）。",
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
        "description": "显式固定的 NovelAI 供应商模型 ID。",
        "type": "string",
        "enum": [
          "nai-diffusion-4-5-curated",
          "nai-diffusion-4-5-full",
          "nai-diffusion-5-curated",
          "nai-diffusion-5-full"
        ],
        "default": "nai-diffusion-5-full"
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
        "maxItems": 1,
        "default": []
      },
      "imgRatio": {
        "description": "仅 1:1 / 2:3 / 3:2 可仅靠 resolution 预设生成；选择 3:4 / 4:3 / 9:16 / 16:9 / 21:9 / custom 时必须同时提供 64 倍数的 width 和 height（如 16:9 用 1344×768、9:16 用 768×1344）。",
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
          "custom"
        ],
        "default": "2:3"
      },
      "resolution": {
        "type": "string",
        "enum": [
          "small",
          "normal",
          "large"
        ],
        "default": "normal"
      },
      "n": {
        "type": "integer",
        "minimum": 1,
        "maximum": 6,
        "default": 1
      },
      "credentialSource": {
        "type": "string",
        "const": "platform",
        "default": "platform"
      },
      "preciseReferenceImages": {
        "description": "V4.5 精确参考图 fileId，最多 10 张；可与 images 底图同时使用",
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 10,
        "default": []
      },
      "preciseReferenceSettings": {
        "description": "按图片顺序设置每张精确参考图；省略时全部使用默认值",
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "type": {
              "type": "string",
              "enum": [
                "character&style",
                "character",
                "style"
              ],
              "default": "character&style"
            },
            "strength": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "default": 1
            },
            "fidelity": {
              "type": "number",
              "minimum": 0,
              "maximum": 1,
              "default": 1
            }
          },
          "additionalProperties": false
        },
        "maxItems": 10,
        "default": []
      },
      "mode": {
        "type": "string",
        "enum": [
          "anime",
          "furry"
        ],
        "default": "anime"
      },
      "effort": {
        "type": "string",
        "enum": [
          "medium",
          "high"
        ]
      },
      "transparentBackground": {
        "type": "boolean"
      },
      "varietyPlus": {
        "type": "boolean"
      },
      "positionMode": {
        "type": "string",
        "enum": [
          "auto",
          "custom"
        ]
      },
      "ratioLocked": {
        "type": "boolean",
        "default": false
      },
      "negativePrompt": {
        "type": "string"
      },
      "width": {
        "type": "integer",
        "minimum": 64,
        "maximum": 2048,
        "multipleOf": 64
      },
      "height": {
        "type": "integer",
        "minimum": 64,
        "maximum": 2048,
        "multipleOf": 64
      },
      "seed": {
        "type": "integer",
        "minimum": 0,
        "maximum": 4294967295
      },
      "steps": {
        "type": "integer",
        "minimum": 1,
        "maximum": 50,
        "default": 28
      },
      "scale": {
        "type": "number",
        "minimum": 0,
        "maximum": 10,
        "multipleOf": 0.1,
        "default": 5
      },
      "sampler": {
        "type": "string",
        "enum": [
          "k_euler",
          "k_euler_ancestral",
          "k_dpmpp_2s_ancestral",
          "k_dpmpp_2m",
          "k_dpmpp_sde",
          "ddim_v3"
        ],
        "default": "k_euler_ancestral"
      },
      "qualityToggle": {
        "type": "boolean",
        "default": true
      },
      "strength": {
        "type": "number",
        "minimum": 0.01,
        "maximum": 0.99,
        "multipleOf": 0.01,
        "default": 0.7
      },
      "noise": {
        "type": "number",
        "minimum": 0,
        "maximum": 0.99,
        "multipleOf": 0.01,
        "default": 0
      },
      "characterPrompts": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "name": {
              "type": "string",
              "default": ""
            },
            "gender": {
              "type": "string",
              "enum": [
                "female",
                "male",
                "other"
              ],
              "default": "other"
            },
            "prompt": {
              "type": "string",
              "default": ""
            },
            "negativePrompt": {
              "type": "string"
            },
            "enabled": {
              "type": "boolean",
              "default": true
            },
            "position": {
              "type": "object",
              "properties": {
                "x": {
                  "type": "number",
                  "minimum": 0.1,
                  "maximum": 0.9,
                  "default": 0.5
                },
                "y": {
                  "type": "number",
                  "minimum": 0.1,
                  "maximum": 0.9,
                  "default": 0.5
                }
              },
              "additionalProperties": false
            }
          },
          "additionalProperties": false
        },
        "maxItems": 32,
        "default": []
      }
    },
    "allOf": [
      {
        "if": {
          "required": ["width"]
        },
        "then": {
          "required": ["height"]
        }
      },
      {
        "if": {
          "required": ["height"]
        },
        "then": {
          "required": ["width"]
        }
      },
      {
        "if": {
          "required": ["imgRatio"],
          "properties": {
            "imgRatio": {
              "enum": ["3:4", "4:3", "9:16", "16:9", "21:9", "custom"]
            }
          }
        },
        "then": {
          "required": ["width", "height"]
        }
      }
    ]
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
      "modelType": "NOVELAI",
      "role": "cli",
      "title": "生成图片",
      "action": "generate_image",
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
        "preciseReferenceImages": "{{input.preciseReferenceImages?}}",
        "preciseReferenceSettings": "{{input.preciseReferenceSettings?}}",
        "mode": "{{input.mode?}}",
        "ratioLocked": "{{input.ratioLocked?}}",
        "steps": "{{input.steps?}}",
        "scale": "{{input.scale?}}",
        "sampler": "{{input.sampler?}}",
        "qualityToggle": "{{input.qualityToggle?}}",
        "strength": "{{input.strength?}}",
        "noise": "{{input.noise?}}",
        "characterPrompts": "{{input.characterPrompts?}}",
        "effort": "{{input.effort?}}",
        "transparentBackground": "{{input.transparentBackground?}}",
        "varietyPlus": "{{input.varietyPlus?}}",
        "positionMode": "{{input.positionMode?}}",
        "negativePrompt": "{{input.negativePrompt?}}",
        "width": "{{input.width?}}",
        "height": "{{input.height?}}",
        "seed": "{{input.seed?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("image"),
  rules: [
    {
      "text": "默认 V5 Full；通过 modelFormat.version 显式选择四个模型。",
      "enforcedBy": "upstream"
    },
    {
      "text": "effort 仅 V5 Full 生效，medium 使用蒸馏模型并忽略主、角色负面提示词。",
      "enforcedBy": "upstream"
    },
    {
      "text": "transparentBackground 仅 V5；varietyPlus 仅 V4.5；不适用参数不保存。",
      "enforcedBy": "upstream"
    },
    {
      "text": "positionMode=auto 不提交坐标；角色 id、name、gender 与顺序保存在任务快照。",
      "enforcedBy": "upstream"
    },
    {
      "text": "images 最多一张，作为图生图底图；省略时使用文生图。",
      "enforcedBy": "upstream"
    },
    {
      "text": "V4.5 preciseReferenceImages 最多 10 张精确参考图，可与 images 同时使用。",
      "enforcedBy": "upstream"
    },
    {
      "text": "preciseReferenceSettings 按图片顺序设置 type（character&style/character/style）、strength/fidelity（0~1，默认 1）；省略设置时使用默认值。",
      "enforcedBy": "upstream"
    },
    {
      "text": "多个角色参考会融合外观，不能当作多个独立角色的绑定。",
      "enforcedBy": "upstream"
    },
    {
      "text": "精确参考不支持 V5，不能与 Vibe Transfer 混用；参考图等比缩放并填充到 1024×1536、1472×1472 或 1536×1024。",
      "enforcedBy": "upstream"
    },
    {
      "text": "精确参考产生额外供应商费用，不属于免费生成。",
      "enforcedBy": "upstream"
    },
    {
      "text": "参考图为 JPEG/PNG、小于 20MB；仅图生图的比例支持 1:1、2:3、3:2、3:4、4:3、9:16、16:9、21:9、5:4、4:5；允许 3% 像素取整误差。",
      "enforcedBy": "upstream"
    },
    {
      "fields": ["imgRatio", "width", "height"],
      "text": "仅 1:1 / 2:3 / 3:2 支持不传 width/height；当 imgRatio 为 3:4 / 4:3 / 9:16 / 16:9 / 21:9 / custom 时，必须同时提供 64 倍数的 width 与 height（例如 16:9 可用 1344×768 或 1472×832），且 width/height 必须成对提供。",
      "enforcedBy": "sdk"
    },
    {
      "text": "自定义尺寸为 64 的倍数，单边 64~2048，总像素最多 3145728。",
      "enforcedBy": "upstream"
    },
    {
      "text": "总像素不超过 409600 时最多 6 张，其余尺寸最多 4 张。",
      "enforcedBy": "upstream"
    },
    {
      "text": "V4.5 最多 6 个角色，V5 最多 32 个；省略 position 时由模型选择位置。",
      "enforcedBy": "upstream"
    },
    {
      "text": "V4.5 角色位置使用 0.1、0.3、0.5、0.7、0.9 网格坐标。",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "characterPrompts"
      ],
      "text": "各模型版本数量上限不同：nai-diffusion-4-5-curated 最多 6 项；nai-diffusion-4-5-full 最多 6 项；nai-diffusion-5-curated 最多 32 项；nai-diffusion-5-full 最多 32 项",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "image.novelai",
    "name": "NovelAI",
    "kind": "generate",
    "mediaType": "image",
    "outputMediaType": "image",
    "execution": "message.create",
    "models": [
      {
        "modelType": "NOVELAI",
        "enabledVersions": [
          "nai-diffusion-4-5-curated",
          "nai-diffusion-4-5-full",
          "nai-diffusion-5-curated",
          "nai-diffusion-5-full"
        ]
      }
    ]
  },
});

export default imageNovelai;
