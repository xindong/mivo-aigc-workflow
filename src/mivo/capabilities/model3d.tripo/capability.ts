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
 * 能力：Tripo 3D（model3d.tripo）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const model3dTripo = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "model3d.tripo",
  version: "1",
  status: "experimental",
  tags: ["mivo","model3d","generate","message-create","tripo3d"],
  description: "Tripo 3D（Mivo 平台）：Tripo P1/P2-preview/V3.1 文生、单图、多视图及自动多视图生 3D；P1 适合低模，P2/V3.1 可控制三角面/四边面；支持新版纹理、去光照、快速贴图，以及模型贴图、分割、补全和 V3.0 重拓扑与 UV。",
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
          "P1",
          "P2-preview",
          "V3.1"
        ],
        "default": "P1"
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
        "maxItems": 4,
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
        "description": "整数目标面数或字符串 auto；不要传数字字符串；规则：P1:50-20000；P2:48-50000，quad 时至 25000；V3.1:三角面 standard 至 1500000、detailed 至 2000000，quad 至 150000；smart_low_poly 时三角面 500-20000、quad 500-10000；各版本均支持 auto",
        "type": "integer",
        "enum": [
          "auto"
        ]
      },
      "resolution": {
        "type": "string",
        "enum": [
          "high",
          "low"
        ],
        "default": "high"
      },
      "geometry_quality": {
        "description": "V3.1 几何质量；detailed 为更精细的几何模式；适用版本：V3.1；服务端默认值：\"standard\"",
        "type": "string",
        "enum": [
          "detailed",
          "standard"
        ]
      },
      "quad": {
        "description": "四边面输出；仅 P2/V3.1 支持，关闭时输出三角面；适用版本：P2-preview / V3.1；服务端默认值：false",
        "type": "boolean"
      },
      "generate_parts": {
        "description": "V3.1 分部件生成；须关闭 texture、pbr、quad、smart_low_poly；适用版本：V3.1；服务端默认值：false",
        "type": "boolean"
      },
      "pbr": {
        "type": "boolean",
        "default": true
      },
      "texture": {
        "type": "boolean",
        "default": true
      },
      "texture_quality": {
        "description": "贴图质量；fast 更快但细节较少，extreme 为 8K 贴图；规则：fast 必须配合 texture_version=v3.5-20260815",
        "type": "string",
        "enum": [
          "fast",
          "standard",
          "detailed",
          "extreme"
        ],
        "default": "standard"
      },
      "model_files": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "generate_action": {
        "type": "string"
      },
      "enable_image_autofix": {
        "type": "boolean"
      },
      "smart_low_poly": {
        "description": "V3.1 智能低模拓扑，适合简单主体；与分部件生成互斥；适用版本：V3.1；服务端默认值：false",
        "type": "boolean"
      },
      "texture_version": {
        "description": "纹理模型版本，独立于几何版本；默认使用新版 v3.5",
        "type": "string",
        "enum": [
          "v3.5-20260815",
          "v3.0-20250812",
          "v2.5-20250123"
        ],
        "default": "v3.5-20260815"
      },
      "delight": {
        "description": "去除参考图中的烘焙光照；仅 v3.5 纹理生效，关闭保留原光照",
        "type": "boolean",
        "default": true
      },
      "face_limit": {
        "description": "旧字段仅兼容历史请求；新请求统一使用 faceCount",
        "type": "integer"
      },
      "auto_size": {
        "type": "boolean"
      },
      "export_uv": {
        "type": "boolean"
      },
      "compress": {
        "type": "string",
        "enum": [
          "none",
          "geometry"
        ]
      },
      "model_seed": {
        "type": "integer"
      },
      "texture_seed": {
        "type": "integer"
      },
      "negative_prompt": {
        "type": "string"
      },
      "texture_alignment": {
        "type": "string",
        "enum": [
          "original_image",
          "geometry"
        ]
      },
      "orientation": {
        "type": "string",
        "enum": [
          "default",
          "align_image"
        ]
      },
      "texture_mode": {
        "type": "string",
        "enum": [
          "text",
          "single_image",
          "four_view"
        ]
      },
      "texture_prompt": {
        "type": "string"
      },
      "style_image": {
        "type": "string"
      },
      "texture_image": {
        "type": "string"
      },
      "texture_images": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "granularity": {
        "type": "string",
        "enum": [
          "coarse",
          "medium",
          "fine"
        ]
      },
      "hint": {
        "type": "string"
      },
      "completion_mode": {
        "type": "string",
        "enum": [
          "ai_completion",
          "quick_cap"
        ]
      },
      "source_segment_message_id": {
        "type": "string"
      },
      "retopo_algorithm": {
        "description": "仅用于 highpoly_to_lowpoly；basic=v1.0、smart=v2.0、v3.0=新版",
        "type": "string",
        "enum": [
          "basic",
          "smart",
          "v3.0"
        ],
        "default": "v3.0"
      },
      "smart_uv": {
        "description": "仅用于 v3.0 重拓扑，同步展开 UV，不额外收费；不生成 UV 预览图",
        "type": "boolean",
        "default": false
      },
      "bake": {
        "type": "boolean"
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
        "resolution": "{{input.resolution?}}",
        "geometry_quality": "{{input.geometry_quality?}}",
        "quad": "{{input.quad?}}",
        "generate_parts": "{{input.generate_parts?}}",
        "pbr": "{{input.pbr?}}",
        "texture": "{{input.texture?}}",
        "texture_quality": "{{input.texture_quality?}}",
        "smart_low_poly": "{{input.smart_low_poly?}}",
        "texture_version": "{{input.texture_version?}}",
        "delight": "{{input.delight?}}",
        "retopo_algorithm": "{{input.retopo_algorithm?}}",
        "smart_uv": "{{input.smart_uv?}}",
        "model_files": "{{input.model_files?}}",
        "generate_action": "{{input.generate_action?}}",
        "enable_image_autofix": "{{input.enable_image_autofix?}}",
        "face_limit": "{{input.face_limit?}}",
        "auto_size": "{{input.auto_size?}}",
        "export_uv": "{{input.export_uv?}}",
        "compress": "{{input.compress?}}",
        "model_seed": "{{input.model_seed?}}",
        "texture_seed": "{{input.texture_seed?}}",
        "negative_prompt": "{{input.negative_prompt?}}",
        "texture_alignment": "{{input.texture_alignment?}}",
        "orientation": "{{input.orientation?}}",
        "texture_mode": "{{input.texture_mode?}}",
        "texture_prompt": "{{input.texture_prompt?}}",
        "style_image": "{{input.style_image?}}",
        "texture_image": "{{input.texture_image?}}",
        "texture_images": "{{input.texture_images?}}",
        "granularity": "{{input.granularity?}}",
        "hint": "{{input.hint?}}",
        "completion_mode": "{{input.completion_mode?}}",
        "source_segment_message_id": "{{input.source_segment_message_id?}}",
        "bake": "{{input.bake?}}",
        "part_names": "{{input.part_names?}}"
      }
    },
    pollIntervalMs: 3000,
    pollMaxIntervalMs: 15000,
  }),
  completion: mivoMessageCompletion("model3d"),
  rules: [
    {
      "text": "prompt 与 images 至少一个",
      "enforcedBy": "upstream"
    },
    {
      "text": "P1/V3.1 多视图按前、左、右、后排列，缺失视角传 null",
      "enforcedBy": "upstream"
    },
    {
      "text": "P2 多视图按前、左、后、右排列，缺失视角传 null",
      "enforcedBy": "upstream"
    },
    {
      "text": "faceCount 使用整数或 auto，不同时提交旧字段 face_limit",
      "enforcedBy": "upstream"
    },
    {
      "text": "P1 面数 50-20000；P2 三角面 48-50000、四边面 48-25000",
      "enforcedBy": "upstream"
    },
    {
      "text": "V3.1 三角面 standard 上限 1500000、detailed 上限 2000000，四边面上限 150000；普通模式面数须为正整数",
      "enforcedBy": "upstream"
    },
    {
      "text": "V3.1 smart_low_poly 面数为三角面 500-20000、四边面 500-10000",
      "enforcedBy": "upstream"
    },
    {
      "text": "smart_low_poly 仅支持 V3.1；与 generate_parts 互斥",
      "enforcedBy": "upstream"
    },
    {
      "text": "fast 贴图质量要求 texture_version=v3.5-20260815",
      "enforcedBy": "upstream"
    },
    {
      "text": "模型处理动作放在 payload.generate_action，须提供 model_files[0]",
      "enforcedBy": "upstream"
    },
    {
      "text": "重拓扑 retopo_algorithm 默认 v3.0；smart_uv 仅此版本支持，basic 必须指定面数且不支持 part_names",
      "enforcedBy": "upstream"
    },
    {
      "text": "v3.0/smart 重拓扑支持 auto，三角面 500-20000、四边面 500-10000",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "faceCount"
      ],
      "text": "P1:50-20000；P2:48-50000，quad 时至 25000；V3.1:三角面 standard 至 1500000、detailed 至 2000000，quad 至 150000；smart_low_poly 时三角面 500-20000、quad 500-10000；各版本均支持 auto",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "geometry_quality"
      ],
      "text": "仅在以下版本生效：V3.1",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "quad"
      ],
      "text": "仅在以下版本生效：P2-preview、V3.1",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "generate_parts"
      ],
      "text": "仅在以下版本生效：V3.1",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "texture_quality"
      ],
      "text": "fast 必须配合 texture_version=v3.5-20260815",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "smart_low_poly"
      ],
      "text": "仅在以下版本生效：V3.1",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "model3d.tripo",
    "name": "Tripo 3D",
    "kind": "generate",
    "mediaType": "model3d",
    "outputMediaType": "model3d",
    "execution": "message.create",
    "models": [
      {
        "modelType": "TRIPO3D",
        "enabledVersions": [
          "P1",
          "P2-preview",
          "V3.1"
        ]
      }
    ]
  },
});

export default model3dTripo;
