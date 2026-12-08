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
 * 能力：Meshy（model3d.meshy）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const model3dMeshy = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "model3d.meshy",
  version: "1",
  status: "experimental",
  tags: ["mivo","model3d","generate","message-create","meshy"],
  description: "Meshy（Mivo 平台）：Meshy 7.1/T2/6 文本、单图或多视图生 3D；支持纹理精细化、重新贴图、重拓扑、尺寸调整和格式转换，以及双足人形骨骼绑定、动画库动作和文本生成动作。T2 仅文本/单图、三角面，目标面数 100–15000；Meshy 7 仅用于重新贴图。",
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
        "description": "Meshy 的显式模型版本。",
        "type": "string",
        "enum": [
          "meshy-7.1",
          "meshy-7",
          "meshy-t2",
          "meshy-6"
        ],
        "default": "meshy-7.1"
      },
      "operation": {
        "description": "Meshy 消息的处理阶段。",
        "type": "string",
        "enum": [
          "generate",
          "refine",
          "retexture",
          "remesh",
          "resize",
          "convert",
          "rig",
          "motion",
          "animate"
        ],
        "default": "generate"
      },
      "generation_source": {
        "type": "string",
        "enum": [
          "text",
          "single",
          "multi"
        ],
        "default": "text"
      },
      "prompt": {
        "type": "string",
        "maxLength": 800,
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
      "model_files": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "maxItems": 1,
        "default": []
      },
      "parent_message_id": {
        "type": "string"
      },
      "enable_texture": {
        "type": "boolean",
        "default": false
      },
      "texture_prompt": {
        "type": "string",
        "maxLength": 800,
        "default": ""
      },
      "texture_source": {
        "type": "string",
        "enum": [
          "text",
          "single",
          "multi"
        ]
      },
      "texture_model": {
        "description": "Meshy 重新贴图使用的纹理模型。",
        "type": "string",
        "enum": [
          "meshy-6",
          "meshy-7"
        ],
        "default": "meshy-6"
      },
      "texture_resolution": {
        "type": "string",
        "enum": [
          "2k",
          "4k",
          "8k"
        ],
        "default": "2k"
      },
      "enable_pbr": {
        "type": "boolean",
        "default": true
      },
      "geometry_resolution": {
        "type": "string",
        "enum": [
          "standard",
          "2k",
          "4k"
        ],
        "default": "standard"
      },
      "pose_mode": {
        "type": "string",
        "enum": [
          "",
          "a-pose",
          "t-pose"
        ],
        "default": ""
      },
      "topology": {
        "type": "string",
        "enum": [
          "triangle",
          "quad"
        ],
        "default": "triangle"
      },
      "target_polycount": {
        "type": "integer",
        "minimum": 100,
        "maximum": 300000
      },
      "remove_lighting": {
        "type": "boolean"
      },
      "resize_mode": {
        "type": "string",
        "enum": [
          "auto",
          "height",
          "longest"
        ],
        "default": "auto"
      },
      "resize_value": {
        "type": "number",
        "exclusiveMinimum": 0
      },
      "fileformat": {
        "type": "string",
        "enum": [
          "glb",
          "fbx",
          "obj",
          "usdz"
        ],
        "default": "glb"
      },
      "action_id": {
        "type": "integer",
        "minimum": 0
      },
      "animation_type": {
        "type": "string",
        "enum": [
          "biped",
          "quadruped"
        ],
        "default": "biped"
      },
      "height_meters": {
        "type": "number",
        "exclusiveMinimum": 0,
        "default": 1.7
      },
      "mode": {
        "type": "string",
        "enum": [
          "prime",
          "swift"
        ],
        "default": "prime"
      },
      "duration": {
        "type": "number",
        "minimum": 2,
        "maximum": 10,
        "multipleOf": 0.5,
        "default": 4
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
      "modelType": "MESHY",
      "role": "cli",
      "title": "作3D",
      "action": "generate_3d_model",
      "projectName": "",
      "messageType": "model3d",
      "modelFormat": {
        "version": "{{input.version?}}"
      },
      "payload": {
        "operation": "{{input.operation?}}",
        "generation_source": "{{input.generation_source?}}",
        "prompt": "{{input.prompt?}}",
        "images": "{{input.images?}}",
        "model_files": "{{input.model_files?}}",
        "enable_texture": "{{input.enable_texture?}}",
        "texture_prompt": "{{input.texture_prompt?}}",
        "texture_model": "{{input.texture_model?}}",
        "texture_resolution": "{{input.texture_resolution?}}",
        "enable_pbr": "{{input.enable_pbr?}}",
        "geometry_resolution": "{{input.geometry_resolution?}}",
        "pose_mode": "{{input.pose_mode?}}",
        "topology": "{{input.topology?}}",
        "resize_mode": "{{input.resize_mode?}}",
        "fileformat": "{{input.fileformat?}}",
        "animation_type": "{{input.animation_type?}}",
        "height_meters": "{{input.height_meters?}}",
        "mode": "{{input.mode?}}",
        "duration": "{{input.duration?}}",
        "parent_message_id": "{{input.parent_message_id?}}",
        "texture_source": "{{input.texture_source?}}",
        "target_polycount": "{{input.target_polycount?}}",
        "remove_lighting": "{{input.remove_lighting?}}",
        "resize_value": "{{input.resize_value?}}",
        "action_id": "{{input.action_id?}}"
      }
    },
    pollIntervalMs: 3000,
    pollMaxIntervalMs: 15000,
  }),
  completion: mivoMessageCompletion("model3d"),
  rules: [
    {
      "text": "T2 仅文本/单图、smart-topology、三角面、100–15000 面",
      "enforcedBy": "upstream"
    },
    {
      "text": "多图顺序为正面、左侧、右侧、背面；正面必填",
      "enforcedBy": "upstream"
    },
    {
      "text": "多图不支持 4k geometry_resolution；纹理独立支持 2k/4k/8k",
      "enforcedBy": "upstream"
    },
    {
      "text": "文本生成先 Preview，确认后通过 parent_message_id 发起 Refine",
      "enforcedBy": "upstream"
    },
    {
      "text": "生成参考图支持 JPG/JPEG/PNG/WebP，每张不超过 20MB；动画库使用 action_id",
      "enforcedBy": "upstream"
    },
    {
      "text": "动作绑定仅支持双足人形角色，四足角色会在提交前拒绝",
      "enforcedBy": "upstream"
    },
    {
      "text": "Meshy API Key 由服务端 Consul meshy.api_key 提供",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "model3d.meshy",
    "name": "Meshy",
    "kind": "generate",
    "mediaType": "model3d",
    "outputMediaType": "model3d",
    "execution": "message.create",
    "models": [
      {
        "modelType": "MESHY",
        "enabledVersions": [
          "meshy-7.1",
          "meshy-7",
          "meshy-t2",
          "meshy-6"
        ]
      }
    ]
  },
});

export default model3dMeshy;
