import { SHOW_PIN_UI } from "@/lib/feature-flags";
import { KIND_META } from "@/lib/kind-meta";
import type { DagDisplayEdge, DagDisplayNode, StudioTask } from "@/lib/studio-types";
import { cn } from "@/lib/utils";
import type { WorkflowNode } from "@miragari/aigc-workflow";
import { X } from "lucide-react";
import { motion } from "motion/react";
import { ParamTable, SectionTitle } from "./ParamTable";
import { annotatePlaceholders, buildPlaceholderMap } from "./placeholders";

const STATUS_LABEL: Record<string, string> = {
  queued: "待执行",
  running: "执行中",
  succeeded: "已完成",
  cached: "命中缓存",
  unknown: "结果不明",
  failed: "失败",
};

function specRows(node: WorkflowNode | undefined): Array<[string, unknown]> {
  if (!node) return [];
  if (node.type === "llm") {
    return [
      ["mode", node.mode],
      ["temperature", node.temperature],
      ["maxTokens", node.maxTokens],
      ["requireVision", node.requireVision],
      ["system", node.system],
      ["prompt", node.prompt],
      ["outputFields", node.outputFields?.map((f) => f.name).join(", ")],
    ];
  }
  if (node.type === "generate") {
    return [
      ["outputKind", node.outputKind],
      ["target", node.target],
      ["prompt", node.prompt],
      ["requirements", node.requirements],
      [
        "assetBindings",
        node.assetBindings?.map((b) => `${b.roleHint ? `${b.roleHint} ← ` : ""}${b.source}`),
      ],
      ["routeHints", node.routeHints],
      ["compileHints", node.compileHints],
      ["allowPromptRewrite", node.allowPromptRewrite],
      ["allowFallback", node.allowFallback],
      ["waitTimeoutMs", node.waitTimeoutMs],
    ];
  }
  return [];
}

/** 点击 DAG 节点后在流程图下方展开：节点配置 / 上下游 / 实际入参。 */
export function NodeParamsPanel({
  task,
  node,
  nodes,
  edges,
  onClose,
}: {
  task: StudioTask;
  node: DagDisplayNode;
  nodes: DagDisplayNode[];
  edges: DagDisplayEdge[];
  onClose: () => void;
}) {
  const specNode = task.workflowSpec?.nodes.find((n) => n.id === node.id);
  const step = task.steps.find((s) => s.nodeId === node.id);
  const inspect = step?.inspect;
  const meta = KIND_META[node.mediaKind ?? "llm"];
  const titleOf = (id: string) => nodes.find((n) => n.id === id)?.title ?? id;
  const upstream = edges.filter((e) => e.to === node.id).map((e) => titleOf(e.from));
  const downstream = edges.filter((e) => e.from === node.id).map((e) => titleOf(e.to));
  const pinned = SHOW_PIN_UI && specNode?.type === "generate" ? specNode.pinned : undefined;

  const baseRows: Array<[string, unknown]> = [
    ["节点 ID", node.id],
    ["类型", node.kind === "llm" ? "LLM" : "生成"],
    ["状态", STATUS_LABEL[node.status] ?? node.status],
    ["耗时", node.elapsedMs !== undefined ? `${node.elapsedMs}ms` : undefined],
    ["能力地址", inspect?.address ?? node.capabilityId],
    ["taskId", inspect?.taskId],
    ["产出数量", inspect?.artifactCount],
  ];
  const specTableRows = specRows(specNode);

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16 }}
      className="mt-3 rounded-[16px] bg-black/20 p-3 ring-1 ring-white/[0.08]"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-[8px] bg-gradient-to-br text-white",
              meta.tint,
            )}
          >
            <meta.Icon className="size-3.5" strokeWidth={2} />
          </span>
          <span className="truncate text-[13px] font-medium text-white/90">{node.title}</span>
          <span className="shrink-0 font-mono text-[10px] tracking-[0.14em] text-white/35 uppercase">
            节点参数
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭节点参数"
          className="flex size-6 shrink-0 items-center justify-center rounded-full text-white/45 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-3">
          <div>
            <SectionTitle>基本信息</SectionTitle>
            <ParamTable rows={baseRows} />
          </div>
          {(upstream.length > 0 || downstream.length > 0) && (
            <div>
              <SectionTitle>上下游</SectionTitle>
              <ParamTable
                rows={[
                  ["上游", upstream.join(" · ")],
                  ["下游", downstream.join(" · ")],
                ]}
              />
            </div>
          )}
          {pinned && (
            <div>
              <SectionTitle copyText={JSON.stringify(pinned.inputTemplate, null, 2)}>
                固化模板 ({pinned.address})
              </SectionTitle>
              <ParamTable rows={Object.entries(pinned.inputTemplate)} />
            </div>
          )}
        </div>

        <div className="space-y-3">
          {specTableRows.some(([, v]) => v !== undefined && v !== "") && (
            <div>
              <SectionTitle>节点配置 (Spec)</SectionTitle>
              <ParamTable rows={specTableRows} />
            </div>
          )}
          {inspect?.compiledInput && (
            <div>
              <SectionTitle copyText={JSON.stringify(inspect.compiledInput, null, 2)}>
                实际入参 (Compiled Input)
              </SectionTitle>
              <ParamTable
                rows={Object.entries(
                  annotatePlaceholders(
                    inspect.compiledInput,
                    buildPlaceholderMap(task, specNode),
                  ) as Record<string, unknown>,
                )}
              />
            </div>
          )}
          {!specNode && !inspect?.compiledInput && (
            <div className="rounded-[10px] bg-black/25 px-2.5 py-2 text-[11.5px] text-white/40 ring-1 ring-white/[0.06]">
              该节点尚未产生入参，执行后会在这里显示。
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
