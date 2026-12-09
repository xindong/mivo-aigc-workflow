import { SHOW_PIN_UI } from "@/lib/feature-flags";
import type { StepSubEventStage, TheaterStep } from "@/lib/studio-types";
import { cn } from "@/lib/utils";
import { selectActiveTask, useStudioStore } from "@/store/studio-store";
import { AlertCircle, AlertTriangle, Check, ChevronDown, Copy, Eye, Pin } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { ParamTable, pickKeyParams } from "./ParamTable";
import { TaskParamsCard } from "./TaskParamsCard";
import { annotatePlaceholders, buildPlaceholderMap } from "./placeholders";

const STAGE_META: Record<StepSubEventStage, { label: string; cls: string }> = {
  route: { label: "路由", cls: "bg-primary/20 text-lavender" },
  compile: { label: "拼参", cls: "bg-sky-500/15 text-sky-300" },
  repair: { label: "自修", cls: "bg-sun/15 text-sun" },
  submit: { label: "提交", cls: "bg-emerald-500/15 text-emerald-300" },
  poll: { label: "轮询", cls: "bg-white/[0.07] text-white/55" },
  llm: { label: "LLM", cls: "bg-violet-500/20 text-violet-300" },
  output: { label: "产出", cls: "bg-mint/15 text-mint" },
  error: { label: "错误", cls: "bg-danger/20 text-danger" },
  info: { label: "日志", cls: "bg-white/[0.07] text-white/55" },
};

function hasExpandableContent(step: TheaterStep, hasTextOutput: boolean): boolean {
  return Boolean(
    (step.events && step.events.length > 0) ||
      step.inspect?.address ||
      step.inspect?.taskId ||
      step.inspect?.compiledInput ||
      step.inspect?.llmOutput ||
      step.inspect?.error ||
      hasTextOutput ||
      step.detail,
  );
}

export function StepTimeline() {
  const activeTask = useStudioStore(selectActiveTask);
  const { setInspectedNodeId, resolveUnknown } = useStudioStore();
  const steps = activeTask?.steps ?? [];
  const outputs = activeTask?.outputs ?? [];
  const nodeTextOutputs = activeTask?.nodeTextOutputs ?? {};
  const inspectedNodeId = activeTask?.inspectedNodeId ?? null;

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (steps.length === 0) return null;

  const toggleExpand = (stepId: string) => {
    setExpandedIds((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  };

  const allExpanded = steps.length > 0 && steps.every((s) => expandedIds[s.id]);
  const toggleAll = () => {
    if (allExpanded) {
      setExpandedIds({});
    } else {
      const next: Record<string, boolean> = {};
      for (const s of steps) next[s.id] = true;
      setExpandedIds(next);
    }
  };

  const copyText = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1500);
    });
  };

  return (
    <div className="px-4 pt-6 pb-10 sm:px-6">
      <div className="mx-auto max-w-[920px]">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] tracking-[0.18em] text-white/35 uppercase">
              执行日志
            </span>
            <span className="font-mono text-[10px] text-white/25">点击节点展开详情</span>
          </div>
          <button
            type="button"
            onClick={toggleAll}
            className="rounded-full bg-white/[0.05] px-2.5 py-0.5 font-mono text-[10px] text-white/55 ring-1 ring-white/10 transition-colors hover:bg-white/10 hover:text-white/85 cursor-pointer"
          >
            {allExpanded ? "收起全部" : "展开全部"}
          </button>
        </div>

        {activeTask && <TaskParamsCard task={activeTask} />}

        <div className="relative">
          <AnimatePresence initial={false}>
            {steps.map((step, index) => {
              const isLast = index === steps.length - 1;
              const isRunning = step.status === "running";
              const isOk = step.status === "succeeded" || step.status === "cached";
              const isFailed = step.status === "failed";
              const isUnknown = step.status === "unknown";
              const highlighted = inspectedNodeId === step.nodeId;
              const hasNodeArtifacts = outputs.some((o) => o.nodeId === step.nodeId);
              const nodeText = nodeTextOutputs[step.nodeId];
              const canFocusStage =
                step.nodeId !== "end" && (hasNodeArtifacts || Boolean(nodeText));
              const expandable = hasExpandableContent(step, Boolean(nodeText));
              const expanded = Boolean(expandedIds[step.id]);
              const events = step.events ?? [];
              const inspect = step.inspect;
              const keyParams = pickKeyParams(inspect?.compiledInput);

              return (
                <motion.div
                  key={step.id}
                  layout="position"
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ type: "spring", stiffness: 320, damping: 28 }}
                  className="relative grid grid-cols-[24px_1fr] gap-x-3.5 pb-4 last:pb-1"
                >
                  {!isLast && (
                    <span
                      className={cn(
                        "absolute top-[26px] bottom-0 left-[11.5px] w-px transition-colors duration-300",
                        isOk
                          ? "bg-gradient-to-b from-mint/65 to-white/10"
                          : isFailed
                            ? "bg-gradient-to-b from-danger/50 to-white/10"
                            : "bg-white/12",
                      )}
                    />
                  )}

                  <div className="relative z-10 flex justify-center pt-0.5">
                    {isRunning ? (
                      <span className="relative flex size-6 items-center justify-center">
                        <span className="absolute inset-0 animate-spin rounded-full border-2 border-white/10 border-t-lavender" />
                        <span className="orb-breathe size-2 rounded-full bg-sun" />
                      </span>
                    ) : isOk ? (
                      <span className="flex size-6 items-center justify-center rounded-full bg-mint text-stage shadow-[0_0_14px_rgba(111,211,154,0.4)]">
                        <Check className="size-3.5" strokeWidth={3} />
                      </span>
                    ) : isFailed ? (
                      <span className="flex size-6 items-center justify-center rounded-full bg-danger/20 text-danger ring-1 ring-danger/55">
                        <AlertCircle className="size-3.5" strokeWidth={2.3} />
                      </span>
                    ) : isUnknown ? (
                      <motion.span
                        animate={{ opacity: [1, 0.55, 1] }}
                        transition={{ repeat: Number.POSITIVE_INFINITY, duration: 1.4 }}
                        className="flex size-6 items-center justify-center rounded-full bg-warn text-stage"
                      >
                        <AlertTriangle className="size-3.5" strokeWidth={2.4} />
                      </motion.span>
                    ) : (
                      <span className="size-6 rounded-full ring-1 ring-white/20" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div
                      className={cn(
                        "rounded-[12px] transition-colors",
                        expanded
                          ? "bg-white/[0.035] ring-1 ring-white/[0.09]"
                          : highlighted
                            ? "bg-primary/15 ring-1 ring-primary/35"
                            : "",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2 px-2.5 py-1.5">
                        <button
                          type="button"
                          disabled={!expandable}
                          onClick={() => {
                            if (expandable) toggleExpand(step.id);
                          }}
                          className={cn("min-w-0 flex-1 text-left", expandable && "cursor-pointer")}
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                "truncate text-[13.5px] font-medium text-white/90",
                                isRunning && "shimmer-text",
                              )}
                            >
                              {step.title}
                            </span>
                            <span
                              className={cn(
                                "shrink-0 rounded-full px-2 py-0.5 font-mono text-[9.5px] leading-none",
                                isFailed
                                  ? "bg-danger/15 text-danger"
                                  : SHOW_PIN_UI && step.pinned
                                    ? "bg-sun/15 text-sun"
                                    : "bg-white/[0.07] text-white/50",
                              )}
                            >
                              {step.tag}
                            </span>
                            {SHOW_PIN_UI && step.pinned && (
                              <Pin className="size-3 shrink-0 text-sun" strokeWidth={2} />
                            )}
                            {events.length > 1 && (
                              <span className="shrink-0 font-mono text-[9.5px] text-white/35">
                                {events.length} 条记录
                              </span>
                            )}
                          </div>

                          {keyParams.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1 font-mono text-[10px]">
                              {keyParams.map(([k, v]) => (
                                <span
                                  key={k}
                                  className="rounded bg-white/[0.05] px-1.5 py-0.5 text-white/55"
                                >
                                  {k}=<span className="text-white/80">{v}</span>
                                </span>
                              ))}
                            </div>
                          )}

                          {step.detail && (
                            <div
                              className={cn(
                                "mt-1 text-[12px] leading-relaxed",
                                expanded ? "whitespace-pre-wrap break-all" : "line-clamp-2",
                                isFailed ? "text-danger/85" : "text-white/50",
                              )}
                            >
                              {step.detail}
                            </div>
                          )}
                        </button>

                        <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                          {step.latencyMs !== undefined && (
                            <span className="font-mono text-[11px] text-white/40 tabular-nums">
                              {step.latencyMs}ms
                            </span>
                          )}
                          {canFocusStage && (
                            <button
                              type="button"
                              onClick={() => setInspectedNodeId(step.nodeId)}
                              title="在上方舞台聚焦查看此节点产出"
                              className={cn(
                                "inline-flex h-6 items-center gap-1 rounded-full px-2 text-[10.5px] transition-colors cursor-pointer",
                                highlighted
                                  ? "bg-primary/25 text-lavender ring-1 ring-primary/40"
                                  : "bg-white/[0.05] text-white/55 hover:bg-white/10 hover:text-white",
                              )}
                            >
                              <Eye className="size-3" strokeWidth={1.9} />
                              <span className="hidden sm:inline">看产物</span>
                            </button>
                          )}
                          {expandable && (
                            <button
                              type="button"
                              onClick={() => toggleExpand(step.id)}
                              aria-label={expanded ? "收起节点详情" : "展开节点详情"}
                              title={expanded ? "收起详情" : "展开详情"}
                              className="flex size-6 items-center justify-center rounded-full text-white/45 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                            >
                              <ChevronDown
                                className={cn(
                                  "size-3.5 transition-transform duration-200",
                                  expanded && "rotate-180",
                                )}
                              />
                            </button>
                          )}
                        </div>
                      </div>

                      <AnimatePresence initial={false}>
                        {expanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.18 }}
                            className="overflow-hidden"
                          >
                            <div className="space-y-2.5 border-t border-white/[0.07] px-3 py-2.5 text-[11.5px]">
                              {/* 1. 元信息条 */}
                              {(inspect?.address ||
                                inspect?.taskId ||
                                inspect?.artifactCount !== undefined ||
                                (SHOW_PIN_UI && step.pinned)) && (
                                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px]">
                                  {inspect?.address && (
                                    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-white/75">
                                      能力: {inspect.address}
                                    </span>
                                  )}
                                  {inspect?.taskId && (
                                    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-white/60">
                                      taskId: {inspect.taskId}
                                    </span>
                                  )}
                                  {SHOW_PIN_UI && step.pinned && (
                                    <span className="rounded bg-sun/15 px-1.5 py-0.5 text-sun">
                                      0-LLM Pin 直连
                                    </span>
                                  )}
                                  {inspect?.artifactCount !== undefined && (
                                    <span className="rounded bg-mint/15 px-1.5 py-0.5 text-mint">
                                      产出 {inspect.artifactCount} 项
                                    </span>
                                  )}
                                </div>
                              )}

                              {/* 2. 错误详情卡 */}
                              {inspect?.error && (
                                <div className="rounded-[10px] bg-danger/[0.08] p-2.5 ring-1 ring-danger/30">
                                  <div className="mb-1 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 font-mono text-[10.5px] font-medium text-danger">
                                      <span>错误详情</span>
                                      {inspect.error.code && (
                                        <span className="rounded bg-danger/20 px-1.5 py-0.5">
                                          {inspect.error.code}
                                        </span>
                                      )}
                                      {inspect.error.httpStatus && (
                                        <span className="rounded bg-danger/20 px-1.5 py-0.5">
                                          HTTP {inspect.error.httpStatus}
                                        </span>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        copyText(
                                          `err-${step.id}`,
                                          JSON.stringify(inspect.error, null, 2),
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-danger/80 hover:bg-danger/15 cursor-pointer"
                                    >
                                      <Copy className="size-3" />
                                      <span>
                                        {copiedKey === `err-${step.id}` ? "已复制" : "复制"}
                                      </span>
                                    </button>
                                  </div>
                                  <div className="whitespace-pre-wrap break-all font-mono text-[11px] leading-relaxed text-white/85">
                                    {inspect.error.message}
                                  </div>
                                  {inspect.error.hint && (
                                    <div className="mt-1.5 text-[11px] text-sun/90">
                                      排查提示：{inspect.error.hint}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* 3. 执行过程子时间线 */}
                              {events.length > 0 && (
                                <div>
                                  <div className="mb-1 font-mono text-[10px] tracking-[0.12em] text-white/35 uppercase">
                                    过程轨迹 ({events.length})
                                  </div>
                                  <div className="space-y-1 rounded-[10px] bg-black/25 p-2 ring-1 ring-white/[0.06]">
                                    {events.map((ev, evIdx) => {
                                      const sm = STAGE_META[ev.stage] ?? STAGE_META.info;
                                      return (
                                        <div
                                          key={`${step.id}-ev-${evIdx}-${ev.ts}`}
                                          className="flex items-start gap-2 font-mono text-[11px] leading-snug"
                                        >
                                          <span className="shrink-0 text-[10px] text-white/30 tabular-nums">
                                            {ev.ts}
                                          </span>
                                          <span
                                            className={cn(
                                              "shrink-0 rounded px-1.5 py-0.5 text-[9.5px] leading-none",
                                              sm.cls,
                                            )}
                                          >
                                            {sm.label}
                                          </span>
                                          <span className="min-w-0 flex-1 whitespace-pre-wrap break-all text-white/75">
                                            {ev.message}
                                          </span>
                                          {ev.durationMs !== undefined && (
                                            <span className="shrink-0 text-[10px] text-white/35 tabular-nums">
                                              {ev.durationMs}ms
                                            </span>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* 4. 编译入参 JSON */}
                              {inspect?.compiledInput && activeTask && (
                                <div>
                                  <div className="mb-1 flex items-center justify-between">
                                    <span className="font-mono text-[10px] tracking-[0.12em] text-white/35 uppercase">
                                      编译入参 (Compiled Input)
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        copyText(
                                          `in-${step.id}`,
                                          JSON.stringify(inspect.compiledInput, null, 2),
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-white/50 hover:bg-white/10 hover:text-white/85 cursor-pointer"
                                    >
                                      <Copy className="size-3" />
                                      <span>
                                        {copiedKey === `in-${step.id}` ? "已复制" : "复制 JSON"}
                                      </span>
                                    </button>
                                  </div>
                                  <ParamTable
                                    rows={Object.entries(
                                      annotatePlaceholders(
                                        inspect.compiledInput,
                                        buildPlaceholderMap(
                                          activeTask,
                                          activeTask.workflowSpec?.nodes.find(
                                            (n) => n.id === step.nodeId,
                                          ),
                                        ),
                                      ) as Record<string, unknown>,
                                    )}
                                  />
                                  <details className="mt-1.5">
                                    <summary className="cursor-pointer font-mono text-[10px] text-white/35 hover:text-white/60">
                                      原始 JSON
                                    </summary>
                                    <pre className="mt-1 max-h-52 overflow-auto rounded-[10px] bg-black/35 p-2.5 font-mono text-[11px] leading-relaxed text-white/75 ring-1 ring-white/[0.06]">
                                      {JSON.stringify(inspect.compiledInput, null, 2)}
                                    </pre>
                                  </details>
                                </div>
                              )}

                              {/* 5. LLM 节点结构化输出 */}
                              {(inspect?.llmOutput || nodeText) && (
                                <div>
                                  <div className="mb-1 flex items-center justify-between">
                                    <span className="font-mono text-[10px] tracking-[0.12em] text-white/35 uppercase">
                                      节点输出 ({nodeText?.model ?? step.tag})
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        copyText(
                                          `out-${step.id}`,
                                          typeof inspect?.llmOutput === "string"
                                            ? inspect.llmOutput
                                            : inspect?.llmOutput
                                              ? JSON.stringify(inspect.llmOutput, null, 2)
                                              : (nodeText?.content ?? ""),
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-white/50 hover:bg-white/10 hover:text-white/85 cursor-pointer"
                                    >
                                      <Copy className="size-3" />
                                      <span>
                                        {copiedKey === `out-${step.id}` ? "已复制" : "复制输出"}
                                      </span>
                                    </button>
                                  </div>
                                  <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-[10px] bg-black/35 p-2.5 font-mono text-[11px] leading-relaxed text-white/75 ring-1 ring-white/[0.06]">
                                    {typeof inspect?.llmOutput === "string"
                                      ? inspect.llmOutput
                                      : inspect?.llmOutput
                                        ? JSON.stringify(inspect.llmOutput, null, 2)
                                        : nodeText?.content}
                                  </pre>
                                </div>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {isUnknown && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[16px] bg-warn/10 px-3.5 py-2.5 ring-1 ring-warn/35"
                      >
                        <span className="text-[12.5px] font-medium text-sun">
                          为防止重复扣费已自动暂停，确认上游没有重复执行后即可继续。
                        </span>
                        <button
                          type="button"
                          onClick={() => void resolveUnknown()}
                          className="rounded-full bg-warn px-3.5 py-1.5 text-[12px] font-semibold text-stage cursor-pointer"
                        >
                          确认并继续
                        </button>
                      </motion.div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
