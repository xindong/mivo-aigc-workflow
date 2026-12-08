import { LivingOrb } from "@/components/fx/Ambient";
import { ThumbMediaView } from "@/components/fx/RealMediaView";
import type { StudioTask } from "@/lib/studio-types";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studio-store";
import { AlertTriangle, Check } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

function useTaskElapsed(startedAt: number, finishedAt: number | undefined, busy: boolean): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!busy) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [busy]);
  const end = finishedAt ?? now;
  return `${Math.max(0, (end - startedAt) / 1000).toFixed(1)}s`;
}

function TaskCard({
  task,
  active,
  onSelect,
}: {
  task: StudioTask;
  active: boolean;
  onSelect: () => void;
}) {
  const busy = task.liveStatus === "planning" || task.liveStatus === "running";
  const isDone = task.liveStatus === "succeeded";
  const isAwaitingConfirm = task.liveStatus === "awaiting_confirm";
  const isUnknown = task.liveStatus === "unknown";
  const elapsed = useTaskElapsed(task.startedAt, task.finishedAt, busy);

  const workNodes = task.dagNodes.filter((n) => n.kind !== "start" && n.kind !== "end");
  const doneCount = workNodes.filter(
    (n) => n.status === "succeeded" || n.status === "cached",
  ).length;
  const pct =
    task.liveStatus === "planning"
      ? 10
      : workNodes.length > 0
        ? Math.min(96, Math.round(((doneCount + (busy ? 0.45 : 0)) / workNodes.length) * 100))
        : 14;
  const latestStep = task.steps[task.steps.length - 1];
  const previewOutputs = task.outputs.slice(0, 3);
  const extraCount = Math.max(0, task.outputs.length - 3);

  return (
    <motion.button
      layout
      type="button"
      initial={{ opacity: 0, y: -18, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      whileHover={{ y: -1.5 }}
      transition={{ type: "spring", stiffness: 320, damping: 26 }}
      onClick={onSelect}
      className={cn(
        "group relative flex w-full flex-col overflow-hidden rounded-[18px] text-left ring-1 transition-[background-color,box-shadow] duration-250 cursor-pointer",
        active
          ? "bg-surface ring-primary/75 shadow-[0_14px_34px_-16px_rgba(116,94,245,0.55)]"
          : "bg-surface/65 ring-line hover:bg-surface/90 hover:ring-line-strong",
      )}
    >
      {/* Active accent indicator bar */}
      {active && (
        <motion.span
          layoutId="active-task-indicator"
          className="absolute top-3 bottom-3 left-0 w-[3px] rounded-r-full bg-gradient-to-b from-primary via-lavender to-aqua"
        />
      )}

      {isDone && previewOutputs.length > 0 ? (
        /* COMPLETED STATE: Result-first visual card */
        <div className="flex flex-col p-2.5">
          {/* Result visual strip */}
          <div
            className={cn(
              "grid gap-1.5 overflow-hidden rounded-[12px]",
              previewOutputs.length === 1
                ? "grid-cols-1"
                : previewOutputs.length === 2
                  ? "grid-cols-2"
                  : "grid-cols-3",
            )}
          >
            {previewOutputs.map((art, i) => (
              <div
                key={art.id}
                className={cn(
                  "relative overflow-hidden rounded-[9px] bg-stage-2 ring-1 ring-white/10",
                  previewOutputs.length === 1 ? "aspect-[16/9]" : "aspect-[4/3]",
                )}
              >
                <ThumbMediaView art={art} mode="card" className="absolute inset-0" />
                {i === previewOutputs.length - 1 && extraCount > 0 && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/55 font-mono text-[13px] font-semibold text-white backdrop-blur-[2px]">
                    +{extraCount}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Concise footer below results */}
          <div className="mt-2.5 px-1">
            <div className="line-clamp-1 text-[13px] font-medium text-ink">{task.displayTitle}</div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-mint/15 text-mint">
                  <Check className="size-2.5" strokeWidth={3} />
                </span>
                <span className="truncate text-[11px] text-ink-secondary">{task.targetLabel}</span>
                {task.outputs.length > 1 && (
                  <span className="rounded-full bg-primary/15 px-1.5 py-0.5 font-mono text-[9.5px] leading-none text-lavender">
                    {task.outputs.length} 项
                  </span>
                )}
              </div>
              <span className="shrink-0 font-mono text-[10px] text-ink-muted tabular-nums">
                {elapsed}
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* RUNNING / PLANNING / UNKNOWN STATE: Mini Workflow + Live Log */
        <div className="flex flex-col gap-2.5 p-3">
          {/* Header: Status orb + prompt + timer */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              {busy ? (
                <LivingOrb size={18} busy />
              ) : isAwaitingConfirm ? (
                <span className="size-2 shrink-0 rounded-full bg-lavender shadow-[0_0_8px_rgba(172,152,255,0.8)]" />
              ) : isUnknown ? (
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-warn/20 text-warn">
                  <AlertTriangle className="size-3" strokeWidth={2.2} />
                </span>
              ) : (
                <span className="size-2 shrink-0 rounded-full bg-ink-muted/50" />
              )}
              <span className="line-clamp-1 text-[13px] font-medium text-ink">
                {task.displayTitle}
              </span>
            </div>
            <span className="shrink-0 font-mono text-[10.5px] text-ink-muted tabular-nums">
              {elapsed}
            </span>
          </div>

          {/* Mini workflow node ribbon */}
          {workNodes.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-[10px] bg-canvas/80 px-2.5 py-2 ring-1 ring-line">
              {workNodes.map((n, idx) => {
                const nRun = n.status === "running";
                const nOk = n.status === "succeeded";
                const nWarn = n.status === "unknown";
                return (
                  <div key={n.id} className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span
                      className={cn(
                        "size-2 shrink-0 rounded-full transition-colors",
                        nRun
                          ? "orb-breathe bg-primary shadow-[0_0_8px_rgba(116,94,245,0.9)]"
                          : nOk
                            ? "bg-mint"
                            : nWarn
                              ? "bg-warn"
                              : "bg-white/20",
                      )}
                    />
                    <span
                      className={cn(
                        "truncate text-[11px]",
                        nRun
                          ? "font-medium text-white"
                          : nOk
                            ? "text-ink-secondary"
                            : "text-ink-muted",
                      )}
                    >
                      {n.title}
                    </span>
                    {idx < workNodes.length - 1 && (
                      <span
                        className={cn(
                          "h-px flex-1",
                          nOk ? "bg-mint/50" : nRun ? "bg-primary/50" : "bg-line",
                        )}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Live hairline progress + latest 1-line log */}
          <div className="space-y-1.5">
            {busy && (
              <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                <motion.div
                  className="h-full bg-gradient-to-r from-primary via-lavender to-aqua"
                  initial={false}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.35 }}
                />
              </div>
            )}
            <div className="flex items-center justify-between gap-2 text-[11.5px]">
              <span
                className={cn(
                  "truncate",
                  busy ? "shimmer-text" : isUnknown ? "text-warn" : "text-ink-secondary",
                )}
              >
                {latestStep
                  ? `${latestStep.title}${latestStep.detail ? ` · ${latestStep.detail}` : ""}`
                  : task.liveTitle}
              </span>
              <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 font-mono text-[9.5px] text-lavender">
                {task.targetLabel}
              </span>
            </div>
          </div>
        </div>
      )}
    </motion.button>
  );
}

export function TaskListPane() {
  const { tasks, activeTaskId, selectTask } = useStudioStore();
  const runningCount = tasks.filter(
    (t) => t.liveStatus === "planning" || t.liveStatus === "running",
  ).length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between px-4 pt-2 pb-2 sm:px-5">
        <div className="flex items-center gap-2">
          <span className="text-[12px] font-semibold tracking-[0.02em] text-ink-secondary">
            任务队列
          </span>
          <span className="rounded-full bg-rail px-2 py-0.5 font-mono text-[10.5px] text-ink-muted">
            {tasks.length}
          </span>
        </div>
        {runningCount > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-2.5 py-0.5 font-mono text-[10.5px] text-lavender">
            <span className="orb-breathe size-1.5 rounded-full bg-lavender" />
            {runningCount} 运行中
          </span>
        )}
      </div>

      <div className="thin-scroll flex-1 overflow-y-auto px-3 pb-3 sm:px-4">
        <div className="flex flex-col gap-2.5">
          <AnimatePresence initial={false}>
            {tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                active={task.id === (activeTaskId ?? tasks[0]?.id)}
                onSelect={() => selectTask(task.id)}
              />
            ))}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
