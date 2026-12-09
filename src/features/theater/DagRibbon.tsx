import { useJustCompleted } from "@/components/fx/RevealEffects";
import { SHOW_PIN_UI } from "@/lib/feature-flags";
import { KIND_META } from "@/lib/kind-meta";
import type { DagDisplayEdge, DagDisplayNode } from "@/lib/studio-types";
import { cn } from "@/lib/utils";
import { selectActiveTask, useStudioStore } from "@/store/studio-store";
import { AlertCircle, Loader2, Pin, RotateCcw } from "lucide-react";
import { motion } from "motion/react";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { NodeParamsPanel } from "./NodeParamsPanel";

/** 流动彗星的分层：宽而淡的光晕 → 渐亮的尾迹 → 细而亮的头部（头部对齐同一前沿）。 */
const COMET_LAYERS = [
  { key: "halo", len: 30, width: 6, stroke: "#745ef5", opacity: 0.16 },
  { key: "tail", len: 26, width: 2.2, stroke: "#745ef5", opacity: 0.45 },
  { key: "mid", len: 14, width: 2.4, stroke: "#ac98ff", opacity: 0.85 },
  { key: "head", len: 5, width: 2.8, stroke: "#58e0d1", opacity: 1 },
  { key: "core", len: 2, width: 1.4, stroke: "#ffffff", opacity: 1 },
] as const;

function isDoneStatus(s: string): boolean {
  return s === "succeeded" || s === "cached";
}

interface EdgePath {
  id: string;
  d: string;
  flowing: boolean;
  done: boolean;
}

export function DagRibbon({
  name,
  nodes,
  edges,
}: {
  name: string;
  nodes: DagDisplayNode[];
  edges: DagDisplayEdge[];
}) {
  const activeTask = useStudioStore(selectActiveTask);
  const { setInspectedNodeId, toggleNodePin, pinAllEligibleNodes, rerunActiveTaskWithPins } =
    useStudioStore();
  const inspectedNodeId = activeTask?.inspectedNodeId ?? null;
  const outputs = activeTask?.outputs ?? [];
  const isTaskBusy = activeTask?.liveStatus === "running" || activeTask?.liveStatus === "planning";
  // 「详情」展开的节点：仅当它同时是当前聚焦节点时才显示参数面板
  const [detailNodeId, setDetailNodeId] = useState<string | null>(null);
  useEffect(() => {
    // 聚焦节点变化（含取消聚焦）时收起详情，避免下次再选中同一节点时面板自动弹出
    setDetailNodeId((cur) => (cur !== null && cur !== inspectedNodeId ? null : cur));
  }, [inspectedNodeId]);
  const justDone = useJustCompleted(
    Object.fromEntries(nodes.map((n) => [n.id, n.status])),
    isDoneStatus,
    activeTask?.id ?? "",
  );
  const genNodes = nodes.filter((n) => n.kind === "generate");
  const pinnableGenNodes = genNodes.filter((n) => n.pinnable || n.pinned);
  const pinnedGenNodes = genNodes.filter((n) => n.pinned);
  const allPinned = genNodes.length > 0 && pinnedGenNodes.length === genNodes.length;

  const containerRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Record<string, HTMLElement | null>>({});
  const [paths, setPaths] = useState<EdgePath[]>([]);
  const gradId = `edge-${useId().replace(/:/g, "")}`;

  const colIndices = Array.from(new Set(nodes.map((n) => n.col))).sort((a, b) => a - b);
  const columns = colIndices.map((col) => nodes.filter((n) => n.col === col));

  const recomputePaths = useCallback(() => {
    const host = containerRef.current;
    if (!host) return;
    const hostRect = host.getBoundingClientRect();
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const next: EdgePath[] = [];

    for (const edge of edges) {
      const fromEl = nodeRefs.current[edge.from];
      const toEl = nodeRefs.current[edge.to];
      const fromNode = byId.get(edge.from);
      const toNode = byId.get(edge.to);
      if (!fromEl || !toEl || !fromNode || !toNode) continue;

      const r1 = fromEl.getBoundingClientRect();
      const r2 = toEl.getBoundingClientRect();
      const x1 = r1.right - hostRect.left;
      const y1 = r1.top + r1.height / 2 - hostRect.top;
      const x2 = r2.left - hostRect.left;
      const y2 = r2.top + r2.height / 2 - hostRect.top;
      const dx = Math.max(22, Math.abs(x2 - x1) * 0.5);

      const isNodeDone = (status: DagDisplayNode["status"]) =>
        status === "succeeded" || status === "cached";
      next.push({
        id: edge.id,
        d: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`,
        // 仅当上游节点已真正完成且下游节点已进入 running 时才显示流动动画；未完成节点绝不向下一节点播放流光
        flowing: isNodeDone(fromNode.status) && toNode.status === "running",
        done: isNodeDone(fromNode.status) && isNodeDone(toNode.status),
      });
    }
    // 位置没变就不触发重渲染（运行中会高频调用）
    setPaths((prev) =>
      prev.length === next.length &&
      prev.every(
        (p, i) => p.d === next[i]?.d && p.flowing === next[i]?.flowing && p.done === next[i]?.done,
      )
        ? prev
        : next,
    );
  }, [nodes, edges]);

  useLayoutEffect(() => {
    recomputePaths();
  }, [recomputePaths]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => recomputePaths());
    ro.observe(el);
    // 节点自身宽度变化（文案、状态、描边）会让后续列整体位移，也需要重算连线终点
    for (const nodeEl of Object.values(nodeRefs.current)) {
      if (nodeEl) ro.observe(nodeEl);
    }
    return () => ro.disconnect();
  }, [recomputePaths]);

  // 运行期间页面布局会持续变化（滚动条出现/消失、日志追加、节点位移动画），
  // 仅靠 ResizeObserver 会漏掉纯位移，导致连线停在节点前留空隙。运行中逐帧校准，结束后自动停止。
  const needsLiveSync = nodes.some((n) => n.status === "running") || paths.some((p) => p.flowing);
  useEffect(() => {
    if (!needsLiveSync) {
      recomputePaths();
      return;
    }
    let raf = 0;
    const tick = () => {
      recomputePaths();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [needsLiveSync, recomputePaths]);

  if (nodes.length === 0) return null;

  return (
    <div className="px-4 pt-5 sm:px-6">
      <div className="mx-auto max-w-[920px] rounded-[22px] bg-surface/90 p-4 ring-1 ring-white/[0.08]">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <span className="font-serif text-[21px] leading-none text-white">{name}</span>
            <span className="font-mono text-[10px] tracking-[0.14em] text-white/35 uppercase">
              点击节点查看单步结果
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {SHOW_PIN_UI &&
              !isTaskBusy &&
              pinnableGenNodes.length > 0 &&
              pinnedGenNodes.length < pinnableGenNodes.length && (
                <button
                  type="button"
                  onClick={() => pinAllEligibleNodes()}
                  title="将全部已成功的生成节点固化为 0-LLM 节点（自动反代上游引用）"
                  className="inline-flex h-6.5 items-center gap-1 rounded-full bg-white/[0.06] px-2.5 text-[11px] font-medium text-white/70 ring-1 ring-white/12 transition-colors hover:bg-sun/15 hover:text-sun hover:ring-sun/35 cursor-pointer"
                >
                  <Pin className="size-3" strokeWidth={2} />
                  <span>{genNodes.length > 1 ? "Pin 全部" : "固化节点"}</span>
                </button>
              )}
            {SHOW_PIN_UI && !isTaskBusy && pinnedGenNodes.length > 0 && (
              <button
                type="button"
                onClick={() => void rerunActiveTaskWithPins()}
                title="已固化节点将跳过 LLM 路由与参数编译，直接调用 router.replay() 重跑"
                className="inline-flex h-6.5 items-center gap-1 rounded-full bg-sun/15 px-2.5 text-[11px] font-medium text-sun ring-1 ring-sun/40 transition-colors hover:bg-sun/25 cursor-pointer"
              >
                <RotateCcw className="size-3" strokeWidth={2} />
                <span>
                  {allPinned
                    ? "0-LLM 重跑"
                    : `固化重跑 (${pinnedGenNodes.length}/${genNodes.length})`}
                </span>
              </button>
            )}
            {inspectedNodeId && (
              <button
                type="button"
                onClick={() => setInspectedNodeId(null)}
                className="rounded-full bg-primary/20 px-2.5 py-0.5 text-[11px] font-medium text-lavender ring-1 ring-primary/40 transition-colors hover:bg-primary/30 cursor-pointer"
              >
                查看全部结果
              </button>
            )}
            <span className="ml-0.5 font-mono text-[10px] text-white/35">
              {nodes.filter((n) => n.kind !== "start" && n.kind !== "end").length} STEPS
            </span>
          </div>
        </div>

        <div className="stage-scroll overflow-x-auto pb-1">
          <div
            ref={containerRef}
            className="relative flex min-w-max items-center justify-between gap-7 px-3 py-3"
          >
            <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
              <defs>
                <linearGradient id={gradId} x1="0" x2="1">
                  <stop offset="0" stopColor="#745ef5" />
                  <stop offset="0.5" stopColor="#ac98ff" />
                  <stop offset="1" stopColor="#58e0d1" />
                </linearGradient>
              </defs>
              {paths.map((p) => (
                <g key={p.id}>
                  <path
                    d={p.d}
                    fill="none"
                    stroke={p.done ? "#6fd39a" : "rgba(255,255,255,0.14)"}
                    strokeOpacity={p.done ? 0.75 : 1}
                    strokeWidth={p.done ? 1.8 : 1.4}
                    className="transition-[stroke] duration-500"
                  />
                  {p.flowing && (
                    <>
                      {/* 底线：淡色渐变，表明这条边正在传递 */}
                      <path
                        d={p.d}
                        fill="none"
                        stroke={`url(#${gradId})`}
                        strokeOpacity={0.28}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                      />
                      {/* 彗星：光晕 + 尾迹 + 亮头，共用同一条路径，纯 stroke-dashoffset 位移 */}
                      {COMET_LAYERS.map((layer) => (
                        <path
                          key={layer.key}
                          d={p.d}
                          pathLength={100}
                          fill="none"
                          stroke={layer.stroke}
                          strokeOpacity={layer.opacity}
                          strokeWidth={layer.width}
                          strokeLinecap="round"
                          strokeDasharray={`${layer.len} 300`}
                          className="edge-comet"
                          style={{ "--L": `${layer.len}px` } as CSSProperties}
                        />
                      ))}
                    </>
                  )}
                </g>
              ))}
            </svg>

            {columns.map((colNodes, colIdx) => (
              <div key={colIndices[colIdx]} className="relative z-10 flex flex-col gap-2.5">
                {colNodes.map((node, i) => {
                  const isTerm = node.kind === "start" || node.kind === "end";
                  if (isTerm) {
                    const ok = node.status === "succeeded";
                    const isEndAll = node.kind === "end" && inspectedNodeId === null && ok;
                    const isStartInspected = node.kind === "start" && inspectedNodeId === "start";
                    return (
                      <button
                        key={node.id}
                        ref={(el) => {
                          nodeRefs.current[node.id] = el;
                        }}
                        type="button"
                        onClick={() => {
                          if (node.kind === "end") setInspectedNodeId(null);
                          else setInspectedNodeId("start");
                        }}
                        title={node.kind === "end" ? "查看全部最终结果" : "查看本轮前置素材与选项"}
                        className={cn(
                          "relative flex size-5 cursor-pointer items-center justify-center rounded-full ring-1 transition-all duration-300",
                          isStartInspected
                            ? "bg-primary/30 ring-primary shadow-[0_0_0_3px_rgba(116,94,245,0.3)]"
                            : ok
                              ? "bg-mint/20 ring-mint"
                              : "bg-white/5 ring-white/25",
                          isEndAll && "shadow-[0_0_0_3px_rgba(111,211,154,0.22)]",
                        )}
                      >
                        {justDone.has(node.id) && (
                          <span className="node-ring pointer-events-none absolute inset-0 rounded-full ring-2 ring-mint/70" />
                        )}
                        <span
                          className={cn(
                            "size-2 rounded-full transition-colors",
                            isStartInspected ? "bg-lavender" : ok ? "bg-mint" : "bg-white/40",
                          )}
                        />
                      </button>
                    );
                  }

                  const isRunning = node.status === "running";
                  const isDone = node.status === "succeeded" || node.status === "cached";
                  const isFailed = node.status === "failed";
                  const isUnknown = node.status === "unknown";
                  const inspected = inspectedNodeId === node.id;
                  const meta = KIND_META[node.mediaKind ?? "llm"];
                  const nodeArtifactCount = outputs.filter((o) => o.nodeId === node.id).length;

                  return (
                    <motion.div
                      key={node.id}
                      ref={(el) => {
                        nodeRefs.current[node.id] = el;
                      }}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        type: "spring",
                        stiffness: 300,
                        damping: 24,
                        delay: colIdx * 0.06 + i * 0.03,
                      }}
                      whileHover={{ y: -1 }}
                      className={cn(
                        "group/node relative flex min-w-[172px] items-center justify-between gap-1.5 rounded-[16px] bg-stage-3/90 px-2.5 py-2 text-left ring-1 transition-[box-shadow,background-color] duration-300",
                        inspected
                          ? "bg-primary/20 ring-primary shadow-[0_0_0_3px_rgba(116,94,245,0.28)]"
                          : isRunning
                            ? "ring-primary/85 shadow-[0_0_0_3px_rgba(116,94,245,0.2),0_0_24px_rgba(88,224,209,0.16)]"
                            : isFailed
                              ? "bg-danger/[0.08] ring-danger/70 shadow-[0_0_0_3px_rgba(239,68,68,0.16)]"
                              : isDone
                                ? "ring-mint/50 hover:ring-white/40"
                                : isUnknown
                                  ? "ring-warn shadow-[0_0_0_3px_rgba(245,177,61,0.2)]"
                                  : "ring-white/12 hover:ring-white/30",
                      )}
                    >
                      {justDone.has(node.id) && (
                        <span className="node-ring pointer-events-none absolute inset-0 rounded-[16px] ring-2 ring-mint/70" />
                      )}
                      {(() => {
                        const detailOpen = detailNodeId === node.id && inspected;
                        return (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (detailOpen) {
                                setDetailNodeId(null);
                                return;
                              }
                              if (!inspected) setInspectedNodeId(node.id);
                              setDetailNodeId(node.id);
                            }}
                            aria-label={detailOpen ? "收起节点详情" : "查看节点详情"}
                            className={cn(
                              "absolute -top-2.5 -right-2 z-20 inline-flex h-5 cursor-pointer items-center gap-0.5 rounded-full px-2 text-[10.5px] font-medium shadow-md ring-1 transition-opacity duration-150",
                              detailOpen
                                ? "bg-primary text-white opacity-100 ring-primary"
                                : "bg-stage-3 text-white/85 opacity-0 ring-white/25 group-hover/node:opacity-100 hover:bg-primary hover:text-white focus-visible:opacity-100",
                            )}
                          >
                            {detailOpen ? "收起" : "详情"}
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() => setInspectedNodeId(node.id)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                      >
                        <span
                          className={cn(
                            "relative flex size-8 shrink-0 items-center justify-center rounded-[11px] bg-gradient-to-br text-white",
                            isFailed ? "from-danger to-rose-600" : meta.tint,
                            !isRunning &&
                              !isDone &&
                              !isFailed &&
                              !inspected &&
                              "opacity-50 grayscale",
                          )}
                        >
                          {isRunning ? (
                            <Loader2 className="size-4 animate-spin" strokeWidth={2.2} />
                          ) : isFailed ? (
                            <AlertCircle className="size-4" strokeWidth={2.2} />
                          ) : (
                            <meta.Icon className="size-4" strokeWidth={2} />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[13px] font-medium leading-tight text-white/95">
                              {node.title}
                            </span>
                            {SHOW_PIN_UI && node.pinned && (
                              <span className="shrink-0 rounded bg-sun/15 px-1 py-0.5 font-mono text-[9px] leading-none font-semibold text-sun ring-1 ring-sun/30">
                                0-LLM
                              </span>
                            )}
                          </div>
                          <div
                            className={cn(
                              "truncate font-mono text-[10px]",
                              isFailed
                                ? "text-danger"
                                : isRunning
                                  ? "text-lavender"
                                  : "text-white/45",
                            )}
                          >
                            {isFailed
                              ? "执行失败"
                              : isRunning
                                ? SHOW_PIN_UI && node.pinned
                                  ? "0-LLM 直连中…"
                                  : "执行中…"
                                : node.elapsedMs !== undefined
                                  ? `${node.elapsedMs}ms`
                                  : ((SHOW_PIN_UI ? node.pinnedAddress : undefined) ??
                                    node.capabilityId ??
                                    node.kind)}
                          </div>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        {nodeArtifactCount > 1 && (
                          <span className="rounded-full bg-primary/25 px-1.5 py-0.5 font-mono text-[9.5px] leading-none font-semibold text-lavender">
                            {nodeArtifactCount}
                          </span>
                        )}
                        {SHOW_PIN_UI &&
                          node.kind === "generate" &&
                          (() => {
                            const canTogglePin = Boolean(node.pinned || node.pinnable);
                            return (
                              <button
                                type="button"
                                disabled={!canTogglePin}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (canTogglePin) toggleNodePin(node.id);
                                }}
                                title={
                                  node.pinned
                                    ? `已固化为 0-LLM 节点 (${node.pinnedAddress ?? node.capabilityId ?? "pinned"}) · 点击取消固化`
                                    : canTogglePin
                                      ? "一键固化为 0-LLM 节点（下次重跑跳过 LLM 路由与编译）"
                                      : "节点运行完成后可一键固化为 0-LLM 节点"
                                }
                                aria-label="切换节点固化"
                                className={cn(
                                  "flex size-6 items-center justify-center rounded-full transition-colors",
                                  node.pinned
                                    ? "bg-sun/15 text-sun ring-1 ring-sun/35 hover:bg-sun/25 cursor-pointer"
                                    : canTogglePin
                                      ? "text-white/50 hover:bg-sun/15 hover:text-sun cursor-pointer"
                                      : "text-white/20 opacity-50 cursor-not-allowed",
                                )}
                              >
                                <Pin className="size-3" strokeWidth={2} />
                              </button>
                            );
                          })()}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {activeTask &&
          inspectedNodeId &&
          detailNodeId === inspectedNodeId &&
          (() => {
            const node = nodes.find(
              (n) => n.id === inspectedNodeId && n.kind !== "start" && n.kind !== "end",
            );
            return node ? (
              <NodeParamsPanel
                key={node.id}
                task={activeTask}
                node={node}
                nodes={nodes}
                edges={edges}
                onClose={() => setDetailNodeId(null)}
              />
            ) : null;
          })()}
      </div>
    </div>
  );
}
