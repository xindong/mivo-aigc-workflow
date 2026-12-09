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
 * 能力：Tripo 3D 动作绑定（tool.tripo-animation）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const toolTripoAnimation = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "tool.tripo-animation",
  version: "1",
  status: "experimental",
  tags: ["mivo","tool","model3d","generate","message-create","tripo3d"],
  description: "Tripo 3D 动作绑定（Mivo 平台）：给已有 3D 模型绑定 Tripo 双足预设动作，包括待机、行走、奔跑、跳跃和情绪动作；支持新版人形绑定及 Unity/Unreal/VRM 等骨骼规格、保留几何体与原地动画。",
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
      "animation": {
        "type": "string",
        "enum": [
          "preset:biped:idle",
          "preset:biped:look_around",
          "preset:biped:walk",
          "preset:biped:run",
          "preset:biped:jump",
          "preset:biped:slash",
          "preset:biped:hurt",
          "preset:biped:defeat_03",
          "preset:biped:agree",
          "preset:biped:cry",
          "preset:biped:cheer",
          "preset:biped:defeat_02",
          "preset:biped:angry_01",
          "preset:biped:laugh_01",
          "preset:biped:afraid"
        ],
        "default": "preset:biped:idle"
      },
      "spec": {
        "description": "人形骨骼命名规格，可选择游戏引擎或 DCC 兼容骨架",
        "type": "string",
        "enum": [
          "tripo",
          "mixamo",
          "actorcore",
          "unity",
          "unreal",
          "vrm"
        ],
        "default": "tripo"
      },
      "output_format": {
        "description": "动画模型输出格式",
        "type": "string",
        "enum": [
          "glb",
          "fbx"
        ],
        "default": "glb"
      },
      "export_with_geometry": {
        "description": "输出包含模型几何体",
        "type": "boolean",
        "default": true
      },
      "animate_in_place": {
        "description": "原地播放动作，去除根节点位移",
        "type": "boolean",
        "default": false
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
      "title": "作3D-动作绑定",
      "action": "animate_rig",
      "projectName": "",
      "messageType": "model3d",
      "payload": {
        "model_files": "{{input.model_files?}}",
        "animation": "{{input.animation?}}",
        "spec": "{{input.spec?}}",
        "output_format": "{{input.output_format?}}",
        "export_with_geometry": "{{input.export_with_geometry?}}",
        "animate_in_place": "{{input.animate_in_place?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("model3d"),
  rules: [
    {
      "text": "该能力会依次执行导入、骨骼检查、绑定和预设动作重定向",
      "enforcedBy": "upstream"
    },
    {
      "text": "双足人形使用 v3.0-20260909 绑定；其他骨骼类型保持 v2.5",
      "enforcedBy": "upstream"
    },
    {
      "text": "spec 只对双足人形骨骼生效；当前预设动作列表为 biped 动作",
      "enforcedBy": "upstream"
    },
    {
      "text": "modelFormat.version=V3.0 是兼容路由标识，不是供应商模型版本号",
      "enforcedBy": "upstream"
    },
    {
      "text": "不发送已废弃的 bake_animation；原地动作使用 animate_in_place",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "tool.tripo-animation",
    "name": "Tripo 3D 动作绑定",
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

export default toolTripoAnimation;
