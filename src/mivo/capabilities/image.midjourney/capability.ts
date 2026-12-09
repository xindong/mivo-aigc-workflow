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
 * 能力：Midjourney（image.midjourney）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const imageMidjourney = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "image.midjourney",
  version: "1",
  status: "experimental",
  tags: ["mivo","image","generate","message-create","mj"],
  description: "Midjourney（Mivo 平台）：默认 MJ V8.2；支持 MJ/Niji 常规生成、混图、V8 多图编辑、风格/角色/全方位参考。人物或物体身份保持优先使用 V8 Edit。",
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
      "v": {
        "description": "规则：MJ 版本使用 server 原生字段 v；不要传 version、--v 前缀或同时传 niji；除非满足 /modelFormat/niji 存在，否则必填",
        "type": "string",
        "enum": [
          "8.2",
          "8.1",
          "7.0",
          "6.1"
        ],
        "default": "8.2"
      },
      "niji": {
        "description": "规则：Niji 使用 server 原生字段 niji；使用时删除 modelFormat.v；除非满足 /modelFormat/v 存在，否则必填",
        "type": "string",
        "enum": [
          "8",
          "7",
          "6"
        ]
      },
      "q": {
        "description": "规则：画质取值以 enumByVersion 为准；不支持或冲突时采用默认画质；适用版本：--v 7.0 / --v 6.1",
        "type": "string",
        "enum": [
          "0.5",
          "1",
          "2",
          "4"
        ]
      },
      "s": {
        "description": "规则：风格化强度 s，范围 0-1000",
        "type": "string",
        "minimum": 0,
        "maximum": 1000
      },
      "raw": {
        "description": "规则：Raw 模式开关，true 时映射为 --raw；仅 Niji 8 支持；适用版本：--niji 8",
        "type": "boolean"
      },
      "p": {
        "description": "规则：个性化 profile code，不带 --p 前缀",
        "type": "string"
      },
      "seed": {
        "type": "integer",
        "minimum": 0,
        "maximum": 4294967295
      },
      "extra_prompt": {
        "description": "规则：补充提示词，不作为 CLI 参数",
        "type": "string"
      },
      "sref": {
        "description": "规则：风格参考远端 file ID",
        "type": "string"
      },
      "sw": {
        "description": "规则：风格参考权重，默认 100",
        "type": "string",
        "minimum": 0,
        "maximum": 1000
      },
      "cref": {
        "description": "规则：角色参考远端 file ID；V8 自动转为 Edit 参考图；适用版本：--v 6.1 / --niji 6",
        "type": "string"
      },
      "cw": {
        "description": "规则：角色参考权重，默认 100；适用版本：--v 6.1 / --niji 6",
        "type": "string",
        "minimum": 0,
        "maximum": 100
      },
      "oref": {
        "description": "规则：全方位参考远端 file ID；V8 自动转为 Edit 参考图；适用版本：--v 7.0",
        "type": "string"
      },
      "ow": {
        "description": "规则：全方位参考权重，默认 100；适用版本：--v 7.0",
        "type": "string",
        "minimum": 1,
        "maximum": 1000
      },
      "iws": {
        "description": "规则：普通参考图全局 --iw 权重，默认 1；Edit 不使用此字段",
        "type": "array",
        "items": {
          "type": "string"
        },
        "minimum": 0,
        "maximum": 3
      },
      "no": {
        "description": "规则：负面提示词，后端映射为 --no",
        "type": "string"
      },
      "prompt": {
        "description": "除非满足 /action=blend，否则必填",
        "type": "string",
        "default": ""
      },
      "images": {
        "description": "规则：各模式图片数量以 limitsByMode 为准；条件必填：/action=blend",
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 5,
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
          "9:16",
          "16:9",
          "21:9"
        ],
        "default": "1:1"
      },
      "resolution": {
        "description": "规则：清晰度 1K/2K，分别映射为 --sd/--hd；适用版本：--v 8.2 / --v 8.1 / --niji 8",
        "type": "string",
        "enum": [
          "1K",
          "2K"
        ]
      },
      "smarted": {
        "type": "boolean",
        "default": true
      },
      "mjEdit": {
        "description": "规则：V8 原生编辑，提供 1-4 张图片和修改要求，保留人物或物体身份；适用版本：--v 8.2 / --v 8.1；服务端默认值：false",
        "type": "boolean"
      },
      "systemPrompt": {
        "type": "string"
      },
      "videoRatio": {
        "type": "string",
        "enum": [
          "1:1",
          "16:9",
          "9:16"
        ]
      },
      "action": {
        "description": "规则：常规用 imagine；纯混图用 blend;imgPrompt=指令编辑(基于参考图的新提示词生成)",
        "type": "string",
        "enum": [
          "imagine",
          "blend",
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
      "modelType": "MJ",
      "role": "cli",
      "title": "生成图片",
      "action": "{{input.action?}}",
      "projectName": "",
      "messageType": "image",
      "modelFormat": {
        "v": "{{input.v?}}",
        "niji": "{{input.niji?}}",
        "q": "{{input.q?}}",
        "s": "{{input.s?}}",
        "raw": "{{input.raw?}}",
        "p": "{{input.p?}}",
        "seed": "{{input.seed?}}",
        "extra_prompt": "{{input.extra_prompt?}}",
        "sref": "{{input.sref?}}",
        "sw": "{{input.sw?}}",
        "cref": "{{input.cref?}}",
        "cw": "{{input.cw?}}",
        "oref": "{{input.oref?}}",
        "ow": "{{input.ow?}}",
        "iws": "{{input.iws?}}",
        "no": "{{input.no?}}"
      },
      "payload": {
        "prompt": "{{input.prompt?}}",
        "images": "{{input.images?}}",
        "imgRatio": "{{input.imgRatio?}}",
        "smarted": "{{input.smarted?}}",
        "resolution": "{{input.resolution?}}",
        "mjEdit": "{{input.mjEdit?}}",
        "systemPrompt": "{{input.systemPrompt?}}",
        "videoRatio": "{{input.videoRatio?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("image"),
  rules: [
    {
      "text": "默认版本来自 bodyTemplate；MJ 使用 modelFormat.v，Niji 使用 niji，两者互斥",
      "enforcedBy": "upstream"
    },
    {
      "text": "不要使用旧 Ability 的 version/quality/lora/negativePrompt/styles/engine；server 原生字段分别是 v或niji、q、p、no、s",
      "enforcedBy": "upstream"
    },
    {
      "text": "参数版本范围、画质和权重取值以 parameters、variants 和 rules 为准",
      "enforcedBy": "upstream"
    },
    {
      "text": "风格参考使用 sref/sw，角色参考使用 cref/cw，全方位参考使用 oref/ow",
      "enforcedBy": "upstream"
    },
    {
      "text": "sref/cref/oref 为单值远端 file ID；宿主资源引用使用 mode=scalar",
      "enforcedBy": "upstream"
    },
    {
      "text": "V8 身份保持和图片修改使用 payload.mjEdit=true，参考图放在 payload.images",
      "enforcedBy": "upstream"
    },
    {
      "text": "普通参考权重 iws 默认 1，映射为全局 --iw；Edit 与 Blend 不使用 iws",
      "enforcedBy": "upstream"
    },
    {
      "text": "清晰度放在 payload.resolution，1K/2K 分别映射为 --sd/--hd",
      "enforcedBy": "upstream"
    },
    {
      "text": "Niji 8 支持 modelFormat.raw=true，映射为 --raw；其他版本不要传",
      "enforcedBy": "upstream"
    },
    {
      "text": "结构化参数优先于提示词中的同名 CLI 参数，避免重复追加",
      "enforcedBy": "upstream"
    },
    {
      "text": "不支持的画质采用默认值；参考图与画质冲突时保留参考图",
      "enforcedBy": "upstream"
    },
    {
      "text": "Edit 保留风格参考、个性化、比例和清晰度；不进行额外提示词润色",
      "enforcedBy": "upstream"
    },
    {
      "text": "Blend 是纯图片融合，不附加文字或普通生图参数；比例取 blendEnum",
      "enforcedBy": "upstream"
    },
    {
      "text": "imagine 图片数量：0-1 张",
      "enforcedBy": "upstream"
    },
    {
      "text": "edit 图片数量：1-4 张",
      "enforcedBy": "upstream"
    },
    {
      "text": "blend 图片数量：2-5 张",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "v"
      ],
      "text": "除非满足 /modelFormat/niji 存在，否则该字段必填",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "v"
      ],
      "text": "MJ 版本使用 server 原生字段 v；不要传 version、--v 前缀或同时传 niji",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "niji"
      ],
      "text": "除非满足 /modelFormat/v 存在，否则该字段必填",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "niji"
      ],
      "text": "Niji 使用 server 原生字段 niji；使用时删除 modelFormat.v",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "q"
      ],
      "text": "各模型版本支持的取值范围不同：--v 6.1: 0.5/1/2；--v 7.0: 1/2/4",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "q"
      ],
      "text": "仅在以下版本生效：--v 7.0、--v 6.1",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "q"
      ],
      "text": "画质取值以 enumByVersion 为准；不支持或冲突时采用默认画质",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "s"
      ],
      "text": "风格化强度 s，范围 0-1000",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "raw"
      ],
      "text": "仅在以下版本生效：--niji 8",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "raw"
      ],
      "text": "Raw 模式开关，true 时映射为 --raw；仅 Niji 8 支持",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "p"
      ],
      "text": "个性化 profile code，不带 --p 前缀",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "extra_prompt"
      ],
      "text": "补充提示词，不作为 CLI 参数",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "sref"
      ],
      "text": "风格参考远端 file ID",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "sw"
      ],
      "text": "风格参考权重，默认 100",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "cref"
      ],
      "text": "仅在以下版本生效：--v 6.1、--niji 6",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "cref"
      ],
      "text": "角色参考远端 file ID；V8 自动转为 Edit 参考图",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "cw"
      ],
      "text": "仅在以下版本生效：--v 6.1、--niji 6",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "cw"
      ],
      "text": "角色参考权重，默认 100",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "oref"
      ],
      "text": "仅在以下版本生效：--v 7.0",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "oref"
      ],
      "text": "全方位参考远端 file ID；V8 自动转为 Edit 参考图",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "ow"
      ],
      "text": "仅在以下版本生效：--v 7.0",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "ow"
      ],
      "text": "全方位参考权重，默认 100",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "iws"
      ],
      "text": "各模型版本数值上限不同：--niji 6 上限 3；--niji 7 上限 2；--niji 8 上限 2；--v 6.1 上限 3；--v 7.0 上限 3；--v 8.1 上限 3；--v 8.2 上限 3",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "iws"
      ],
      "text": "普通参考图全局 --iw 权重，默认 1；Edit 不使用此字段",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "no"
      ],
      "text": "负面提示词，后端映射为 --no",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "prompt"
      ],
      "text": "除非满足 /action=blend，否则该字段必填",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "images"
      ],
      "text": "条件必填：/action=blend",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "images"
      ],
      "text": "各模式图片数量以 limitsByMode 为准",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "images"
      ],
      "text": "不同模式限制：{\"blend\":{\"max\":5,\"min\":2},\"edit\":{\"max\":4,\"min\":1},\"imagine\":{\"max\":1,\"min\":0}}",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "resolution"
      ],
      "text": "仅在以下版本生效：--v 8.2、--v 8.1、--niji 8",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "resolution"
      ],
      "text": "清晰度 1K/2K，分别映射为 --sd/--hd",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "mjEdit"
      ],
      "text": "仅在以下版本生效：--v 8.2、--v 8.1",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "mjEdit"
      ],
      "text": "V8 原生编辑，提供 1-4 张图片和修改要求，保留人物或物体身份",
      "enforcedBy": "upstream"
    },
    {
      "fields": [
        "action"
      ],
      "text": "常规用 imagine；纯混图用 blend;imgPrompt=指令编辑(基于参考图的新提示词生成)",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "image.midjourney",
    "name": "Midjourney",
    "kind": "generate",
    "mediaType": "image",
    "outputMediaType": "image",
    "execution": "message.create",
    "models": [
      {
        "modelType": "MJ",
        "enabledVersions": [
          "--v 8.2",
          "--v 8.1",
          "--v 7.0",
          "--v 6.1",
          "--niji 8",
          "--niji 7",
          "--niji 6"
        ]
      }
    ]
  },
});

export default imageMidjourney;
