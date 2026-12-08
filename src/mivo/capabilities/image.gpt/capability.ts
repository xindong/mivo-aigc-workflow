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
 * 能力：GPT Image（image.gpt）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const imageGpt = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "image.gpt",
  version: "1",
  status: "stable",
  tags: ["mivo","image","generate","message-create","gpt"],
  verified: {
    date: "2026-12-04",
    notes:
      "经 x-mivo driver 端到端实测通过：POST /state/token 换取 JWT session → POST /message/chat 创建 freeform 会话 → POST /message（gpt-image-2.6-flare、action=imagine、imgRatio=1:1、quality=low、n=1、output_format=png，HTTP 201）→ GET /message/{id} 轮询至 content.status=completed（约 4s），成功提取 images、imageNames、buttons、spendTimeSeconds。未实测：参考图编辑（modal/imgPrompt）、GIF/SVG 输出及 gpt-image-1.5/2.0/2.5 版本。",
    evidence: [
      "capabilities/image.gpt/fixtures/submit-accepted.json",
      "capabilities/image.gpt/fixtures/poll-succeeded.json",
      "test/driver.test.ts",
    ],
  },
  description: "GPT Image（Mivo 平台）：GPT Image 2.6/2.5 Flare/Sunburst、2.0/1.5 通用生图与参考图编辑；2.6 支持 GIF 动图生成及静态参考图编辑、SVG 矢量图生成（仅文生图）。",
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
        "description": "固定 GPT Image 能力与供应商路由使用的模型 ID。",
        "type": "string",
        "enum": [
          "gpt-image-2.6-flare",
          "gpt-image-2.6-sunburst",
          "gpt-image-2.5-flare",
          "gpt-image-2.5-sunburst",
          "gpt-image-2",
          "gpt-image-1.5"
        ],
        "default": "gpt-image-2.6-flare"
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
        "maxItems": 10,
        "default": []
      },
      "imgRatio": {
        "type": "string",
        "enum": [
          "1:1",
          "2:3",
          "3:2",
          "3:4",
          "4:3",
          "5:4",
          "4:5",
          "9:16",
          "16:9",
          "21:9",
          "1:3",
          "3:1"
        ],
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
        ]
      },
      "n": {
        "type": "integer",
        "minimum": 1,
        "maximum": 10,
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
      "quality": {
        "description": "规则：gpt-image-2.5/2.6 支持 auto、low、medium、high、xhigh、max；gpt-image-2 仅支持至 high；gpt-image-1.5 必须省略；适用版本：gpt-image-2.6-flare / gpt-image-2.6-sunburst / gpt-image-2.5-flare / gpt-image-2.5-sunburst / gpt-image-2；服务端默认值：\"auto\"",
        "type": "string",
        "enum": [
          "auto",
          "low",
          "medium",
          "high",
          "xhigh",
          "max"
        ]
      },
      "complexity": {
        "description": "规则：控制渲染前的规划复杂度，省略时为 high，与 quality 独立；适用版本：gpt-image-2.6-flare / gpt-image-2.6-sunburst",
        "type": "string",
        "enum": [
          "low",
          "medium",
          "high"
        ]
      },
      "size": {
        "description": "规则：GIF 仅支持 auto，省略时按 auto 处理，不支持自定义尺寸；其他 gpt-image-2.5/2.6 输出支持 auto 或 widthxheight；gpt-image-2 支持私有精确尺寸；适用版本：gpt-image-2.6-flare / gpt-image-2.6-sunburst / gpt-image-2.5-flare / gpt-image-2.5-sunburst / gpt-image-2",
        "type": "string"
      },
      "provider": {
        "type": "string",
        "enum": [
          "openai",
          "baidu"
        ]
      },
      "background": {
        "type": "string",
        "enum": [
          "auto",
          "opaque",
          "transparent"
        ],
        "default": "auto"
      },
      "output_format": {
        "description": "规则：SVG/GIF 仅限 GPT Image 2.6；SVG 仅文生图且固定 n=1；GIF 支持文生图及静态参考图编辑，不支持遮罩或标注图；GIF 尺寸仅支持 size=auto，不支持自定义尺寸；当前无法使用 Mivo 直接对 SVG 进行后处理，需先转为 PNG 等位图",
        "type": "string",
        "enum": [
          "png",
          "jpeg",
          "webp",
          "svg",
          "gif"
        ],
        "default": "png"
      },
      "svg": {
        "description": "规则：SVG 作者模型及可选 reasoning.effort；省略时使用平台 gptimage.svg_model 配置，缺省作者为 gpt-6-luna；启用作者模型选择的通道要求提供 model；适用版本：gpt-image-2.6-flare / gpt-image-2.6-sunburst",
        "type": "object",
        "properties": {
          "model": {
            "type": "string",
            "minLength": 1,
            "pattern": "\\S"
          },
          "reasoning": {
            "type": "object",
            "properties": {
              "effort": {
                "type": "string",
                "enum": [
                  "none",
                  "minimal",
                  "low",
                  "medium",
                  "high",
                  "xhigh",
                  "max"
                ]
              }
            },
            "additionalProperties": false
          }
        },
        "required": [
          "model"
        ],
        "additionalProperties": false
      },
      "frame_count": {
        "description": "规则：GIF 帧数为 2–16，省略时为 9；适用版本：gpt-image-2.6-flare / gpt-image-2.6-sunburst",
        "type": "integer",
        "minimum": 2,
        "maximum": 16
      },
      "frame_duration_ms": {
        "description": "规则：每帧时长（毫秒），省略为 200，供应商按 10ms 取整；适用版本：gpt-image-2.6-flare / gpt-image-2.6-sunburst",
        "type": "integer",
        "minimum": 20,
        "maximum": 2000
      },
      "markup": {
        "description": "规则：透明 PNG 标注图的 Mivo fileId；必须与首张参考图尺寸一致；不能与 maskBase64 或 prompt_rewriter 同时使用；适用版本：gpt-image-2.5-flare / gpt-image-2.5-sunburst / gpt-image-2.6-flare / gpt-image-2.6-sunburst",
        "type": "string",
        "pattern": "^[0-9a-fA-F]{24}$"
      },
      "output_compression": {
        "type": "integer",
        "minimum": 0,
        "maximum": 100
      },
      "maskBase64": {
        "type": "string"
      },
      "input_fidelity": {
        "type": "string",
        "enum": [
          "low",
          "high"
        ]
      },
      "action": {
        "description": "规则：无参考图用 imagine/generate；有参考图用 modal;imgPrompt=指令编辑(基于参考图的新提示词生成)",
        "type": "string",
        "enum": [
          "imagine",
          "modal",
          "generate",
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
      "modelType": "GPT",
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
        "n": "{{input.n?}}",
        "quality": "{{input.quality?}}",
        "output_format": "{{input.output_format?}}",
        "resolution": "{{input.resolution?}}",
        "credentialSource": "{{input.credentialSource?}}",
        "complexity": "{{input.complexity?}}",
        "size": "{{input.size?}}",
        "provider": "{{input.provider?}}",
        "background": "{{input.background?}}",
        "svg": "{{input.svg?}}",
        "frame_count": "{{input.frame_count?}}",
        "frame_duration_ms": "{{input.frame_duration_ms?}}",
        "markup": "{{input.markup?}}",
        "output_compression": "{{input.output_compression?}}",
        "maskBase64": "{{input.maskBase64?}}",
        "input_fidelity": "{{input.input_fidelity?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("image"),
  rules: [
    {
      "text": "当前无法使用 Mivo 直接对 SVG 进行后处理，需先转为 PNG 等位图",
      "enforcedBy": "upstream"
    },
    {
      "text": "SVG 作者配置使用 svg.model 和可选 svg.reasoning.effort，独立于图片模型",
      "enforcedBy": "upstream"
    },
    {
      "text": "gpt-image-2.6 支持 SVG/GIF 文生图；SVG 仅 n=1；GIF 还支持静态参考图编辑",
      "enforcedBy": "upstream"
    },
    {
      "text": "GIF 支持帧数与帧时长，不支持 maskBase64 遮罩或 markup 标注图",
      "enforcedBy": "upstream"
    },
    {
      "text": "GIF 仅支持 size=auto，省略时按 auto 处理；不支持自定义尺寸，imgRatio 不控制每帧尺寸",
      "enforcedBy": "upstream"
    },
    {
      "text": "SVG 不支持编辑；SVG/GIF 不支持流式、压缩率及 prompt_rewriter",
      "enforcedBy": "upstream"
    },
    {
      "text": "markup 使用透明 PNG 的 fileId，与首图同尺寸，不得与 maskBase64 同用",
      "enforcedBy": "upstream"
    },
    {
      "text": "gpt-image-2.6 支持 complexity low/medium/high",
      "enforcedBy": "upstream"
    },
    {
      "text": "gpt-image-2.5/2.6 支持 Baidu/OpenAI，平台默认 Baidu，失败时回退 OpenAI",
      "enforcedBy": "upstream"
    },
    {
      "text": "gpt-image-2.5 支持 1、2、4 张生成；局部重绘固定为单张",
      "enforcedBy": "upstream"
    },
    {
      "text": "除 GIF 外，gpt-image-2.5/2.6 支持 auto 或符合 16px 对齐规则的自定义 size",
      "enforcedBy": "upstream"
    },
    {
      "text": "GPT Image 2.5 支持带 mask 的局部重绘；透明背景仅支持 PNG/WebP；压缩率仅支持 JPEG/WebP",
      "enforcedBy": "upstream"
    },
    {
      "text": "gpt-image-2.5 最多 10 张参考图；gpt-image-1.5 最多 5 张参考图",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "images"
      ],
      "text": "各模型版本数量上限不同：gpt-image-2.6-flare 最多 10 项；gpt-image-2.6-sunburst 最多 10 项；gpt-image-2.5-flare 最多 10 项；gpt-image-2.5-sunburst 最多 10 项；gpt-image-2 最多 10 项；gpt-image-1.5 最多 5 项",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "imgRatio"
      ],
      "text": "各模型版本支持的取值范围不同：gpt-image-2.6-flare: 1:1/2:3/3:2/3:4/4:3/9:16/16:9/21:9/5:4/4:5/1:3/3:1；gpt-image-2.6-sunburst: 1:1/2:3/3:2/3:4/4:3/9:16/16:9/21:9/5:4/4:5/1:3/3:1；gpt-image-2.5-flare: 1:1/2:3/3:2/3:4/4:3/9:16/16:9/21:9/5:4/4:5/1:3/3:1；gpt-image-2.5-sunburst: 1:1/2:3/3:2/3:4/4:3/9:16/16:9/21:9/5:4/4:5/1:3/3:1；gpt-image-1.5: 1:1/2:3/3:2",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "quality"
      ],
      "text": "仅在以下版本生效：gpt-image-2.6-flare、gpt-image-2.6-sunburst、gpt-image-2.5-flare、gpt-image-2.5-sunburst、gpt-image-2",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "quality"
      ],
      "text": "gpt-image-2.5/2.6 支持 auto、low、medium、high、xhigh、max；gpt-image-2 仅支持至 high；gpt-image-1.5 必须省略",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "complexity"
      ],
      "text": "仅在以下版本生效：gpt-image-2.6-flare、gpt-image-2.6-sunburst",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "complexity"
      ],
      "text": "控制渲染前的规划复杂度，省略时为 high，与 quality 独立",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "size"
      ],
      "text": "仅在以下版本生效：gpt-image-2.6-flare、gpt-image-2.6-sunburst、gpt-image-2.5-flare、gpt-image-2.5-sunburst、gpt-image-2",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "size"
      ],
      "text": "GIF 仅支持 auto，省略时按 auto 处理，不支持自定义尺寸；其他 gpt-image-2.5/2.6 输出支持 auto 或 widthxheight；gpt-image-2 支持私有精确尺寸",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "output_format"
      ],
      "text": "SVG/GIF 仅限 GPT Image 2.6；SVG 仅文生图且固定 n=1；GIF 支持文生图及静态参考图编辑，不支持遮罩或标注图；GIF 尺寸仅支持 size=auto，不支持自定义尺寸；当前无法使用 Mivo 直接对 SVG 进行后处理，需先转为 PNG 等位图",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "svg"
      ],
      "text": "仅在以下版本生效：gpt-image-2.6-flare、gpt-image-2.6-sunburst",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "svg"
      ],
      "text": "SVG 作者模型及可选 reasoning.effort；省略时使用平台 gptimage.svg_model 配置，缺省作者为 gpt-6-luna；启用作者模型选择的通道要求提供 model",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "frame_count"
      ],
      "text": "仅在以下版本生效：gpt-image-2.6-flare、gpt-image-2.6-sunburst",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "frame_count"
      ],
      "text": "GIF 帧数为 2–16，省略时为 9",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "frame_duration_ms"
      ],
      "text": "仅在以下版本生效：gpt-image-2.6-flare、gpt-image-2.6-sunburst",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "frame_duration_ms"
      ],
      "text": "每帧时长（毫秒），省略为 200，供应商按 10ms 取整",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "markup"
      ],
      "text": "仅在以下版本生效：gpt-image-2.5-flare、gpt-image-2.5-sunburst、gpt-image-2.6-flare、gpt-image-2.6-sunburst",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "markup"
      ],
      "text": "透明 PNG 标注图的 Mivo fileId；必须与首张参考图尺寸一致；不能与 maskBase64 或 prompt_rewriter 同时使用",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "action"
      ],
      "text": "无参考图用 imagine/generate；有参考图用 modal;imgPrompt=指令编辑(基于参考图的新提示词生成)",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "image.gpt",
    "name": "GPT Image",
    "kind": "generate",
    "mediaType": "image",
    "outputMediaType": "image",
    "execution": "message.create",
    "models": [
      {
        "modelType": "GPT",
        "enabledVersions": [
          "gpt-image-2.6-flare",
          "gpt-image-2.6-sunburst",
          "gpt-image-2.5-flare",
          "gpt-image-2.5-sunburst",
          "gpt-image-2",
          "gpt-image-1.5"
        ]
      }
    ]
  },
});

export default imageGpt;
