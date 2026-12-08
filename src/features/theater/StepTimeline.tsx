import { cn } from "@/lib/utils";
import { selectActiveTask, useStudioStore } from "@/store/studio-store";
import { AlertTriangle, Check, Pin } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

export function StepTimeline() {
  const activeTask = useStudioStore(selectActiveTask);
  const { setInspectedNodeId, resolveUnknown } = useStudioStore();
  const steps = activeTask?.steps ?? [];
  const inspectedNodeId = activeTask?.inspectedNodeId ?? null;

  if (steps.length === 0) return null;

  return (
    <div className="px-4 pt-6 pb-10 sm:px-6">
      <div className="mx-auto max-w-[920px]">
        <div className="mb-3 font-mono text-[10px] tracking-[0.18em] text-white/35 uppercase">
          执行日志
        </div>
        <div className="relative">
          <AnimatePresence initial={false}>
            {steps.map((step, index) => {
              const isLast = index === steps.length - 1;
              const isRunning = step.status === "running";
              const isOk = step.status === "succeeded";
              const isUnknown = step.status === "unknown";
              const highlighted = inspectedNodeId === step.nodeId;
              const clickable = step.nodeId !== "end";

              return (
                <motion.div
                  key={step.id}
                  layout
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ type: "spring", stiffness: 320, damping: 28 }}
                  className="relative grid grid-cols-[24px_1fr] gap-x-3.5 pb-4 last:pb-1"
                >
                  {!isLast && (
                    <motion.span
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.5 }}
                      style={{ originY: 0 }}
                      className={cn(
                        "absolute top-[26px] bottom-0 left-[11.5px] w-px",
                        isOk ? "bg-gradient-to-b from-mint/70 to-white/10" : "bg-white/12",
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
                      <motion.span
                        initial={{ scale: 0, rotate: -90 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: "spring", stiffness: 500, damping: 15 }}
                        className="flex size-6 items-center justify-center rounded-full bg-mint text-stage shadow-[0_0_16px_rgba(111,211,154,0.45)]"
                      >
                        <Check className="size-3.5" strokeWidth={3} />
                      </motion.span>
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
                    <button
                      type="button"
                      disabled={!clickable}
                      onClick={() => {
                        if (clickable) setInspectedNodeId(step.nodeId);
                      }}
                      className={cn(
                        "block w-full rounded-[12px] px-2 py-1 -mx-2 text-left transition-colors disabled:opacity-100",
                        clickable && "cursor-pointer hover:bg-white/[0.04]",
                        highlighted && "bg-primary/15 ring-1 ring-primary/35",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={cn(
                              "truncate text-[14px] font-medium text-white/90",
                              isRunning && "shimmer-text",
                            )}
                          >
                            {step.title}
                          </span>
                          <span className="shrink-0 rounded-full bg-white/[0.07] px-2 py-0.5 font-mono text-[9.5px] leading-none text-white/50">
                            {step.tag}
                          </span>
                          {step.pinned && (
                            <Pin className="size-3 shrink-0 text-sun" strokeWidth={2} />
                          )}
                        </div>
                        {step.latencyMs !== undefined && (
                          <span className="shrink-0 font-mono text-[11px] text-white/40 tabular-nums">
                            {step.latencyMs}ms
                          </span>
                        )}
                      </div>

                      {step.detail && (
                        <div className="mt-1 truncate text-[12.5px] text-white/50">
                          {step.detail}
                        </div>
                      )}
                    </button>

                    {isUnknown && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[16px] bg-warn/10 px-3.5 py-2.5 ring-1 ring-warn/35"
                      >
                        <span className="text-[12.5px] font-medium text-sun">
                          为防止重复扣费已自动暂停，确认上游没有重复执行后即可继续。
                        </span>
                        <motion.button
                          type="button"
                          onClick={() => void resolveUnknown()}
                          className="rounded-full bg-warn px-3.5 py-1.5 text-[12px] font-semibold text-stage cursor-pointer"
                        >
                          确认并继续
                        </motion.button>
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
