/**
 * @miragari/mivo-capabilities —— Mivo 平台能力定义与 x-mivo 执行驱动，配合 @miragari/async-exec 使用。
 *
 *   import { createExecutor, envSecrets, MemoryStore } from "@miragari/async-exec";
 *   import { capabilities, mivoArtifactPlugin, mivoDriver } from "@miragari/mivo-capabilities";
 *   const ex = await createExecutor(
 *     {
 *       store: new MemoryStore(),
 *       secrets: envSecrets(),
 *       config: { BASE_URL },
 *       drivers: [mivoDriver()],
 *       artifacts: [mivoArtifactPlugin()],
 *     },
 *     capabilities,
 *   );
 *
 * 定义是纯数据；同样的内容也以 JSON 随包发布：@miragari/mivo-capabilities/capabilities/<id>/capability.json。
 * 本入口与 x-mivo driver 均只依赖 @miragari/async-exec/core 与标准 fetch，可在浏览器 / 插件沙箱里使用。
 */
import type { CapabilityDef } from "@miragari/async-exec/core";
import { audioElevenlabsDialogue } from "../capabilities/audio.elevenlabs-dialogue/capability.js";
import { audioElevenlabsSoundEffect } from "../capabilities/audio.elevenlabs-sound-effect/capability.js";
import { audioElevenlabsVoiceDesign } from "../capabilities/audio.elevenlabs-voice-design/capability.js";
import { audioSuno } from "../capabilities/audio.suno/capability.js";
import { audioVolcengineSeedAudio } from "../capabilities/audio.volcengine-seed-audio/capability.js";
import { imageFlux2Pro } from "../capabilities/image.flux-2-pro/capability.js";
import { imageGpt } from "../capabilities/image.gpt/capability.js";
import { imageMidjourney } from "../capabilities/image.midjourney/capability.js";
import { imageNanoBanana } from "../capabilities/image.nano-banana/capability.js";
import { imageNovelai } from "../capabilities/image.novelai/capability.js";
import { imageQwen30Pro } from "../capabilities/image.qwen-3.0-pro/capability.js";
import { imageQwenWan27 } from "../capabilities/image.qwen-wan2.7/capability.js";
import { imageSeedream } from "../capabilities/image.seedream/capability.js";
import { imageSeedreamLayerSeparation } from "../capabilities/image.seedream-layer-separation/capability.js";
import { imageVolcengineLegacy } from "../capabilities/image.volcengine-legacy/capability.js";
import { model3dHunyuan } from "../capabilities/model3d.hunyuan/capability.js";
import { model3dHyper3dGen2 } from "../capabilities/model3d.hyper3d-gen2/capability.js";
import { model3dMeshy } from "../capabilities/model3d.meshy/capability.js";
import { model3dRodin25 } from "../capabilities/model3d.rodin-2.5/capability.js";
import { model3dSeed3d20 } from "../capabilities/model3d.seed3d-2.0/capability.js";
import { model3dTripo } from "../capabilities/model3d.tripo/capability.js";
import { toolDigitalHuman } from "../capabilities/tool.digital-human/capability.js";
import { toolMidjourneyDescribe } from "../capabilities/tool.midjourney-describe/capability.js";
import { toolMotionCapture } from "../capabilities/tool.motion-capture/capability.js";
import { toolRemoveBackground } from "../capabilities/tool.remove-background/capability.js";
import { toolSuperResolution } from "../capabilities/tool.super-resolution/capability.js";
import { toolTripoAnimation } from "../capabilities/tool.tripo-animation/capability.js";
import { toolTripoRemesh } from "../capabilities/tool.tripo-remesh/capability.js";
import { videoJimengDreamActor } from "../capabilities/video.jimeng-dream-actor/capability.js";
import { videoKling30 } from "../capabilities/video.kling-3.0/capability.js";
import { videoKling40 } from "../capabilities/video.kling-4.0/capability.js";
import { videoMidjourney } from "../capabilities/video.midjourney/capability.js";
import { videoMinimaxH3 } from "../capabilities/video.minimax-h3/capability.js";
import { videoMinimaxH3Upscale } from "../capabilities/video.minimax-h3-upscale/capability.js";
import { videoQwenAnimate } from "../capabilities/video.qwen-animate/capability.js";
import { videoQwenWan } from "../capabilities/video.qwen-wan/capability.js";
import { videoSeedance20 } from "../capabilities/video.seedance-2.0/capability.js";
import { videoSeedance25 } from "../capabilities/video.seedance-2.5/capability.js";
import { videoSeedance25Flash } from "../capabilities/video.seedance-2.5-flash/capability.js";

export {
  DEFAULT_MIVO_MIN_SUBMIT_INTERVAL_MS,
  mivoDriver,
  MIVO_DRIVER_NAME,
  type MivoDriverOptions,
  type MivoExecutionDef,
  type MivoOperation,
  type MivoChatSessionSpec,
} from "./driver.js";

export {
  DEFAULT_MIVO_MAX_INPUT_IMAGE_BYTES,
  DEFAULT_MIVO_PREVIEW_IMAGE_STYLE,
  extractMivoFileId,
  mivoArtifactPlugin,
  type MivoArtifactPluginOptions,
  type MivoImageNormalizedInfo,
  type MivoUploadInput,
  type MivoUploadedFile,
} from "./artifacts.js";

export {
  MIVO_BASE_URL_PATTERN,
  MIVO_CONFIG,
  MIVO_DEFAULT_POLICY,
  MIVO_SECRETS,
  MIVO_TASK_STATUS_MAP,
  MIVO_COMMON_ERRORS,
  MIVO_MODEL_EXPORT_COMPLETION,
  MIVO_MODEL_EXPORT_OUTPUT_SCHEMA,
  mivoMessageCompletion,
  mivoMessageOutputSchema,
  mivoExecution,
} from "../capabilities/_shared/mivo.js";

export {
  audioElevenlabsDialogue,
  audioElevenlabsSoundEffect,
  audioElevenlabsVoiceDesign,
  audioSuno,
  audioVolcengineSeedAudio,
  imageFlux2Pro,
  imageGpt,
  imageMidjourney,
  imageNanoBanana,
  imageNovelai,
  imageQwen30Pro,
  imageQwenWan27,
  imageSeedream,
  imageSeedreamLayerSeparation,
  imageVolcengineLegacy,
  model3dHunyuan,
  model3dHyper3dGen2,
  model3dMeshy,
  model3dRodin25,
  model3dSeed3d20,
  model3dTripo,
  toolDigitalHuman,
  toolMidjourneyDescribe,
  toolMotionCapture,
  toolRemoveBackground,
  toolSuperResolution,
  toolTripoAnimation,
  toolTripoRemesh,
  videoJimengDreamActor,
  videoKling30,
  videoKling40,
  videoMidjourney,
  videoMinimaxH3,
  videoMinimaxH3Upscale,
  videoQwenAnimate,
  videoQwenWan,
  videoSeedance20,
  videoSeedance25,
  videoSeedance25Flash,
};

/** 本包当前维护的全部 Mivo 能力（不含 archive/ 里已归档的定义） */
export const capabilities: readonly CapabilityDef[] = [
  audioElevenlabsDialogue,
  audioElevenlabsSoundEffect,
  audioElevenlabsVoiceDesign,
  audioSuno,
  audioVolcengineSeedAudio,
  imageFlux2Pro,
  imageGpt,
  imageMidjourney,
  imageNanoBanana,
  imageNovelai,
  imageQwen30Pro,
  imageQwenWan27,
  imageSeedream,
  imageSeedreamLayerSeparation,
  imageVolcengineLegacy,
  model3dHunyuan,
  model3dHyper3dGen2,
  model3dMeshy,
  model3dRodin25,
  model3dSeed3d20,
  model3dTripo,
  toolDigitalHuman,
  toolMidjourneyDescribe,
  toolMotionCapture,
  toolRemoveBackground,
  toolSuperResolution,
  toolTripoAnimation,
  toolTripoRemesh,
  videoJimengDreamActor,
  videoKling30,
  videoKling40,
  videoMidjourney,
  videoMinimaxH3,
  videoMinimaxH3Upscale,
  videoQwenAnimate,
  videoQwenWan,
  videoSeedance20,
  videoSeedance25,
  videoSeedance25Flash,
];

/** 面向 AI 创作路由的主力能力分组（image.* / video.* / audio.* / model3d.*） */
export const creativeCapabilities: readonly CapabilityDef[] = capabilities.filter((c) =>
  /^(image|video|audio|model3d)\./.test(c.id),
);

/** 面向后期与工具处理的能力分组（tool.*） */
export const toolCapabilities: readonly CapabilityDef[] = capabilities.filter((c) => c.id.startsWith("tool."));

/** 面向底层消息按钮/导出事件的能力分组（event.*；当前版本未收录事件类能力，保留空分组导出） */
export const eventCapabilities: readonly CapabilityDef[] = capabilities.filter((c) => c.id.startsWith("event."));
