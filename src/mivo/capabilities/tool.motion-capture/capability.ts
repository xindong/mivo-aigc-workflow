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
 * 能力：千面视频动作捕捉（tool.motion-capture）
 * 协议：Mivo message.create（经由 x-mivo driver 自动完成鉴权、会话准备与轮询）
 */
export const toolMotionCapture = defineCapability({
  $schema: CAPABILITY_SCHEMA_URL,
  schemaVersion: 1,
  id: "tool.motion-capture",
  version: "1",
  status: "experimental",
  tags: ["mivo","tool","model3d","generate","message-create","qmai"],
  description: "千面视频动作捕捉（Mivo 平台）：从单段人物视频提取全身、半身或自动识别的动作，可选手捕、面捕和 24/30/60/120fps；支持 FBX/BVH/Mixamo/Unreal/VMD 等骨骼输出，手捕/面捕支持范围依骨骼格式而定。",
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
      "video_clips": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "minItems": 1,
        "maxItems": 1,
        "default": []
      },
      "baseModel": {
        "type": "integer",
        "enum": [
          0,
          1
        ],
        "default": 1
      },
      "boneType": {
        "type": "string",
        "enum": [
          "girlFBX",
          "boyFBX",
          "VMD",
          "anim",
          "Warudo",
          "Unreal",
          "BIP",
          "Mixamo",
          "C4D",
          "iClone",
          "Unreal5.5",
          "Unreal5.6",
          "BVH",
          "OnlyFace",
          "Roblox"
        ],
        "default": "girlFBX"
      },
      "captureType": {
        "type": "string",
        "enum": [
          "full",
          "half",
          "auto"
        ],
        "default": "full"
      },
      "handCapture": {
        "type": "boolean",
        "default": true
      },
      "faceCapture": {
        "type": "boolean",
        "default": true
      },
      "frameRate": {
        "type": "integer",
        "enum": [
          24,
          30,
          60,
          120
        ],
        "default": 30
      },
      "standPose": {
        "type": "boolean",
        "default": false
      },
      "physicType": {
        "type": "integer",
        "enum": [
          1,
          2
        ],
        "default": 1
      },
      "poseType": {
        "type": "integer",
        "default": 3
      },
      "physicTimes": {
        "type": "integer",
        "default": 1
      },
      "isStaticCamera": {
        "type": "integer"
      },
      "halfWholeBodyCheck": {
        "type": "integer"
      },
      "description": {
        "type": "string",
        "maxLength": 255
      },
      "piercing": {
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
      "type": "motion"
    },
    body: {
      "chatSessionId": "{{input.chatSessionId?}}",
      "modelType": "QMAI",
      "role": "cli",
      "title": "动捕",
      "action": "generate_model3d",
      "projectName": "",
      "messageType": "model3d",
      "payload": {
        "video_clips": "{{input.video_clips?}}",
        "baseModel": "{{input.baseModel?}}",
        "boneType": "{{input.boneType?}}",
        "captureType": "{{input.captureType?}}",
        "handCapture": "{{input.handCapture?}}",
        "faceCapture": "{{input.faceCapture?}}",
        "frameRate": "{{input.frameRate?}}",
        "standPose": "{{input.standPose?}}",
        "physicType": "{{input.physicType?}}",
        "poseType": "{{input.poseType?}}",
        "physicTimes": "{{input.physicTimes?}}",
        "isStaticCamera": "{{input.isStaticCamera?}}",
        "halfWholeBodyCheck": "{{input.halfWholeBodyCheck?}}",
        "description": "{{input.description?}}",
        "piercing": "{{input.piercing?}}"
      }
    },
    pollIntervalMs: 2000,
    pollMaxIntervalMs: 10000,
  }),
  completion: mivoMessageCompletion("model3d"),
  rules: [
    {
      "text": "输入支持 MP4/H.264，Web 限制小于 400MB、最长 120 秒、分辨率 540~2048",
      "enforcedBy": "upstream"
    },
    {
      "text": "OnlyFace 强制半身+面捕；Roblox 不支持手捕/面捕；多种骨骼格式不支持面捕",
      "enforcedBy": "upstream"
    },
    {
      "text": "VMD/OnlyFace/Roblox 仅支持基础模型 V1.0，且不支持 physicType=2",
      "enforcedBy": "upstream"
    }
  ],
  errors: MIVO_COMMON_ERRORS,
  "x-mivo": {
    "sourceId": "tool.motion-capture",
    "name": "千面视频动作捕捉",
    "kind": "generate",
    "mediaType": "tool",
    "outputMediaType": "model3d",
    "execution": "message.create",
    "models": [
      {
        "modelType": "QMAI",
        "enabledVersions": []
      }
    ]
  },
});

export default toolMotionCapture;
