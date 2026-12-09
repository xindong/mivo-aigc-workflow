/**
 * 「节点固化 (0-LLM Pin)」相关 UI 暂时隐藏：目前没有手动编辑工作流的交互，
 * 固化入口缺少上下文。底层逻辑（store / engine）保持不变，待设计「手动编辑工作流」时一并放出。
 */
export const SHOW_PIN_UI = false;

/**
 * 当前对外开放的 Mivo 能力白名单：与最初展示的 16 项一致。
 * 其余已接入（src/mivo/capabilities/ 里仍保留定义）但暂不常用的能力先整体屏蔽：
 * 不出现在能力选择器里，也不参与智能路由 / 工作流校验，避免被自动选中。
 * 需要放出某项时，把它的 id 加进这里即可。
 */
export const ENABLED_MIVO_CAPABILITY_IDS: ReadonlySet<string> = new Set([
  "image.seedream",
  "image.nano-banana",
  "image.gpt",
  "image.novelai",
  "image.seedream-layer-separation",
  "video.seedance-2.5",
  "video.seedance-2.5-flash",
  "video.kling-4.0",
  "video.minimax-h3",
  "model3d.tripo",
  "model3d.meshy",
  "model3d.seed3d-2.0",
  "tool.remove-background",
  "tool.super-resolution",
]);

/**
 * 智能路由的「多步自动造流」（自动规划动态工作流 DAG）暂时禁用：
 * 智能路由只在已有的工作流 / 原子能力中选择，不再自行规划新的工作流。
 * 底层规划逻辑（real-engine / store）保持不变，待规则成熟后把它改成 true 即可恢复。
 */
export const ENABLE_AUTO_WORKFLOW_PLANNING = false;
