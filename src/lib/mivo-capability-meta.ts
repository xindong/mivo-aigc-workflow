/** 由 mivo-server 能力 Catalog 导出（名称与摘要）；前 16 项沿用产品文案。参数控件由能力协议自动生成，不在此维护。 */
export const CAPABILITY_META: Record<string, { name: string; summary: string }> = {
  "audio.elevenlabs-dialogue": {
    name: "ElevenLabs 对话与配音",
    summary:
      "默认 ElevenLabs v3 配音，支持多段文本、最多 10 个不同音色和 1–2 个结果变体；可在文本中嵌入情绪、语气和停顿标签，生成多说话人对白。",
  },
  "audio.elevenlabs-sound-effect": {
    name: "ElevenLabs 音效",
    summary:
      "根据文本生成环境声、拟音等音效，支持 0.5–30 秒时长、循环和 1–2 个结果变体；可调提示词影响力，并可由服务端尝试将提示词翻译为英文。",
  },
  "audio.elevenlabs-voice-design": {
    name: "ElevenLabs 自定义音色预览",
    summary:
      "根据文字描述设计音色并生成试听预览，可调描述引导强度与响度；用于音色设计，不是按指定文本配音的普通 TTS。",
  },
  "audio.suno": {
    name: "Suno 音乐与歌词",
    summary: "Suno V6 系列支持快速生成和高级创作；旧版本任务仍可轮询执行，独立歌词生成保持兼容",
  },
  "audio.volcengine-seed-audio": {
    name: "Seed Audio 1.0",
    summary:
      "Seed Audio 1.0 支持文本、参考音频、参考图片三种音频生成模式，可引用已有音色；支持多语言、语速/音量/音调控制，输出 WAV/MP3/PCM/OGG Opus。",
  },
  "image.flux-2-pro": {
    name: "FLUX.2 Pro",
    summary: "FLUX.2 Pro 文生图和最多 8 张参考图编辑，支持自定义尺寸。",
  },
  "image.gpt": {
    name: "GPT Image 2.6",
    summary: "OpenAI GPT Image 旗舰，支持透明背景、高保真文字与商业设计版面",
  },
  "image.midjourney": {
    name: "Midjourney",
    summary:
      "默认 MJ V8.2；支持 MJ/Niji 常规生成、混图、V8 多图编辑、风格/角色/全方位参考。人物或物体身份保持优先使用 V8 Edit。",
  },
  "image.nano-banana": {
    name: "Nano Banana (Gemini 3)",
    summary: "Google Gemini 3 图像模型，指令遵循、局部改图与多图人物一致性极强",
  },
  "image.novelai": {
    name: "NovelAI 4.5 / 5",
    summary: "二次元与日系漫画插画主力，支持角色定位、精准参考图与透明背景",
  },
  "image.qwen-3.0-pro": {
    name: "Qwen Image 3.0 Pro",
    summary: "阿里通义万相 Pro，中文海报字体渲染、电商详情图与东方美学稳健",
  },
  "image.qwen-wan2.7": {
    name: "Qwen Wan 2.7",
    summary: "通义万相 2.7，支持思考模式与批量出图，适合概念探索与视觉延展",
  },
  "image.seedream-layer-separation": {
    name: "Seedream 图层拆分",
    summary: "将单张视觉图自动拆分为独立透明前景、主体、背景图层，方便二次设计",
  },
  "image.seedream": {
    name: "Seedream 5.5",
    summary: "字节豆包旗舰生图，写实质感与中文海报排版出色，支持多图参考与 4K",
  },
  "image.volcengine-legacy": {
    name: "火山引擎旧版生图",
    summary: "使用现有 VOLCENGINE handler 的原生字段执行文生图或参考图编辑。",
  },
  "model3d.hunyuan": {
    name: "混元 3D",
    summary:
      "混元 3D 3.1/3.0 文生、单图与多视图生 3D，支持白模、PBR 和目标面数控制；3.1 最多 8 视图，3.0 最多 4 视图且另支持 LowPoly。",
  },
  "model3d.hyper3d-gen2": {
    name: "Hyper3D Gen2",
    summary:
      "ARK Hyper3D Gen2 文生或最多 5 张参考图生 3D，支持 PBR/白模、目标面数控制，可输出 GLB/OBJ/USDZ/FBX/STL；参考图仅 JPG/JPEG/PNG。",
  },
  "model3d.meshy": {
    name: "Meshy 7",
    summary: "全能 3D 资产管线，支持 A/T-pose 角色生成、4K PBR 贴图与四边面重拓扑",
  },
  "model3d.rodin-2.5": {
    name: "Rodin Gen 2.5",
    summary:
      "默认 Rodin Gen 2.5 文生/图生 3D，最多 5 张参考图；支持 PBR、着色或白模、三角面/四边面与目标面数控制，以及高清纹理和纹理去光照。",
  },
  "model3d.seed3d-2.0": {
    name: "Seed3D 2.0",
    summary: "字节 Seed3D 2.0 单图快速重建，商品与静物立体几何还原干净",
  },
  "model3d.tripo": {
    name: "Tripo 3D",
    summary: "高精度图生/文生 3D PBR 网格，支持四视图纹理、智能减面与分件",
  },
  "tool.digital-human": {
    name: "即梦数字人 OmniHuman",
    summary: "一张人物参考图加一段音频驱动数字人视频；作为工具能力，不参与通用视频模型路由。",
  },
  "tool.midjourney-describe": {
    name: "Midjourney 图片描述",
    summary: "使用 Midjourney Describe 分析单张图片，反推生成提示词。",
  },
  "tool.motion-capture": {
    name: "千面视频动作捕捉",
    summary:
      "从单段人物视频提取全身、半身或自动识别的动作，可选手捕、面捕和 24/30/60/120fps；支持 FBX/BVH/Mixamo/Unreal/VMD 等骨骼输出，手捕/面捕支持范围依骨骼格式而定。",
  },
  "tool.remove-background": {
    name: "智能抠图去背景",
    summary: "高精度发丝与透明物体边缘抠图，输出纯净透明底 PNG 供下游合成",
  },
  "tool.super-resolution": {
    name: "4K / 8K 超清放大",
    summary: "保留画面结构的高清纹理增强与 4K/8K 放大精修",
  },
  "tool.tripo-animation": {
    name: "Tripo 3D 动作绑定",
    summary:
      "给已有 3D 模型绑定 Tripo 双足预设动作，包括待机、行走、奔跑、跳跃和情绪动作；支持新版人形绑定及 Unity/Unreal/VRM 等骨骼规格、保留几何体与原地动画。",
  },
  "tool.tripo-remesh": {
    name: "Tripo 高模转低模",
    summary:
      "Tripo 模型减面与重拓扑，默认新版 v3.0，支持自动面数、三角面/四边面、同步展开 UV 和纹理烘焙。",
  },
  "video.jimeng-dream-actor": {
    name: "即梦 DreamActor 换角色",
    summary: "一张人物参考图加一段动作视频，生成换角色视频。",
  },
  "video.kling-3.0": {
    name: "Kling 3.0 Omni 文本与参考视频",
    summary: "Kling 3.0 Omni 支持纯提示词、图片/视频参考、原视频声音和最多 6 个分镜。",
  },
  "video.kling-4.0": {
    name: "Kling 4.0",
    summary: "可灵 4.0 电影级运镜，支持首尾/中间关键帧、元素锁定与高动态表演",
  },
  "video.midjourney": {
    name: "Midjourney 视频",
    summary:
      "使用 Midjourney 原生 --video 协议生成视频，可提供首帧和尾帧，并选择低/高运动强度及循环播放。",
  },
  "video.minimax-h3-upscale": {
    name: "MiniMax H3 视频高清再生成",
    summary: "将已完成的 MiniMax H3 768P 视频按源消息重新生成 2K 高清版本。",
  },
  "video.minimax-h3": {
    name: "MiniMax H3",
    summary: "海螺 H3 视频引擎，动漫/人物动作自然细腻，支持 2K 分辨率与音频驱动",
  },
  "video.qwen-animate": {
    name: "通义万相换角色",
    summary:
      "Wan 2.2 用一张人物图和一段动作视频驱动角色动画，支持仅换角色、同时替换角色与场景、舞蹈三种模式。",
  },
  "video.qwen-wan": {
    name: "通义万相视频",
    summary:
      "Wan 2.5/2.6 文生/图生视频，参考生视频模式支持最多 5 个有序图片/视频素材；支持参考音频和单/多镜头，输出 720P/1080P 视频。",
  },
  "video.seedance-2.0": {
    name: "Seedance 2.0 / Fast",
    summary:
      "Seedance 2.0 / Fast 文生视频及图片、视频、音频多模态参考，最长 15 秒；最多 9 张图、3 段视频、3 段音频，Fast 仅支持 480p/720p。",
  },
  "video.seedance-2.5-flash": {
    name: "Seedance 2.5 Flash",
    summary: "高速低延迟版 Seedance，适合电商快节奏短片与多版本批量试拍",
  },
  "video.seedance-2.5": {
    name: "Seedance 2.5",
    summary: "旗舰音画同出视频模型，支持首尾帧控制、多图全能参考与原生音效",
  },
};
