import type { StudioTask } from "@/lib/studio-types";
import type { WorkflowNode } from "@miragari/aigc-workflow";

const TOKEN_RE = /^\$(PROMPT|IMG_\d+|VID_\d+|AUD_\d+)$/;
const MAX_LEN = 160;

function clip(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > MAX_LEN ? `${flat.slice(0, MAX_LEN)}…` : flat;
}

/** 尽力把 `{{start.slots.x}}` / `{{node.text}}` 之类的模板还原成人能读的文本。 */
function resolveTemplate(tpl: string, task: StudioTask): string {
  return tpl.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (whole, expr: string) => {
    const parts = expr.split(".");
    if (parts[0] === "start" && parts[1] === "slots" && parts[2]) {
      const v = task.resolvedSlots?.[parts[2]];
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean")
        return String(v);
      const slotAsset = task.slotAssets.find((a) => a.slotKey === parts[2]);
      if (slotAsset) return `[${slotAsset.slotLabel}：${slotAsset.name}]`;
      if (task.params[parts[2]]) return task.params[parts[2]] ?? whole;
      return whole;
    }
    const nodeId = parts[0];
    if (nodeId && parts[1] === "text") {
      const t = task.nodeTextOutputs[nodeId];
      if (t) return t.content;
    }
    if (nodeId && parts[1] === "outputs") return `[${nodeId} 的产出]`;
    return whole;
  });
}

/**
 * 占位符 → 真实内容的展示字典（仅用于界面，不影响实际请求）。
 * - $PROMPT：单步任务取用户输入；工作流节点取节点 prompt 模板的还原结果
 * - $IMG_n：按顺序对应本轮素材（具名槽位优先，其次附带的参考图）
 */
export function buildPlaceholderMap(
  task: StudioTask,
  specNode?: WorkflowNode,
): Record<string, string> {
  const map: Record<string, string> = {};

  let prompt = task.prompt;
  if (specNode && (specNode.type === "generate" || specNode.type === "llm") && specNode.prompt) {
    prompt = resolveTemplate(specNode.prompt, task);
  }
  if (prompt?.trim()) map.$PROMPT = clip(prompt);

  const images: string[] =
    task.slotAssets.length > 0
      ? task.slotAssets
          .filter((a) => a.mediaKind === "image")
          .map((a) => `${a.slotLabel}：${a.name}`)
      : task.assets.map((a) => a.name);
  images.forEach((name, i) => {
    map[`$IMG_${i + 1}`] = clip(name);
  });

  const audios = task.slotAssets.filter((a) => a.mediaKind === "audio");
  audios.forEach((a, i) => {
    map[`$AUD_${i + 1}`] = clip(`${a.slotLabel}：${a.name}`);
  });
  return map;
}

/** 深度遍历：把值恰为占位符的字符串改写成「$TOKEN（真实内容）」。 */
export function annotatePlaceholders(value: unknown, map: Record<string, string>): unknown {
  if (typeof value === "string") {
    const m = TOKEN_RE.exec(value);
    if (m) {
      const real = map[value];
      return real ? `${value}（${real}）` : value;
    }
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => annotatePlaceholders(v, map));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        k,
        annotatePlaceholders(v, map),
      ]),
    );
  }
  return value;
}
