import { LivingOrb } from "@/components/fx/Ambient";
import { MANUS_SPRING, cn } from "@/lib/utils";
import { selectActiveTask, useStudioStore } from "@/store/studio-store";
import { ChevronUp, GitBranch, ShieldAlert, Square } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
// import { ArtifactShowcase } from "./ArtifactShowcase";
import { DagRibbon } from "./DagRibbon";
import { StageSpotlight } from "./StageSpotlight";
import { StepTimeline } from "./StepTimeline";
import { WorkflowPlanBar } from "./WorkflowPlanBar";

export function GenerationTheater() {
  const activeTask = useStudioStore(selectActiveTask);
  const { dagExpanded, setDagExpanded, triggerUnknownPreview, cancelActiveTask } = useStudioStore();

  const liveStatus = activeTask?.liveStatus ?? "idle";
  const liveTitle = activeTask?.liveTitle ?? "准备就绪";
  const startedAt = activeTask?.startedAt ?? null;
  const finishedAt = activeTask?.finishedAt;
  const dagName = activeTask?.dagName ?? "";
  const dagNodes = activeTask?.dagNodes ?? [];
  const dagEdges = activeTask?.dagEdges ?? [];

  const [elapsedSec, setElapsedSec] = useState("0.0");
  const isBusy = liveStatus === "planning" || liveStatus === "running";

  useEffect(() => {
    if (!startedAt) {
      setElapsedSec("0.0");
      return;
    }
    if (!isBusy) {
      const end = finishedAt ?? Date.now();
      setElapsedSec(((end - startedAt) / 1000).toFixed(1));
      return;
    }
    const update = () => setElapsedSec(((Date.now() - startedAt) / 1000).toFixed(1));
    update();
    const id = window.setInterval(update, 100);
    return () => window.clearInterval(id);
  }, [startedAt, finishedAt, isBusy]);

  const statusDot =
    liveStatus === "succeeded"
      ? "bg-mint"
      : liveStatus === "awaiting_confirm"
        ? "bg-lavender"
        : liveStatus === "unknown"
          ? "bg-warn"
          : liveStatus === "failed"
            ? "bg-danger"
            : "bg-white/30";

  return (
    <section className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-stage text-white">
      {/* Stage atmosphere (soft radial gradients, zero real-time Gaussian blur) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className={cn(
            "aurora-b absolute -top-[24%] -right-[22%] size-[78%] rounded-full transition-opacity duration-700",
            isBusy ? "opacity-75" : "opacity-35",
          )}
        />
        <div
          className={cn(
            "aurora-a absolute -bottom-[32%] -left-[22%] size-[78%] rounded-full transition-opacity duration-700",
            isBusy ? "opacity-65" : "opacity-30",
          )}
        />
      </div>

      {/* Status bar */}
      <div className="relative flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/[0.07] px-4 select-none sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {isBusy ? (
            <LivingOrb size={18} busy />
          ) : (
            <span className="relative flex size-2.5 items-center justify-center">
              <span className={cn("size-2.5 rounded-full transition-colors", statusDot)} />
            </span>
          )}
          <motion.span
            key={`${activeTask?.id ?? "none"}-${liveTitle}`}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className={cn(
              "truncate text-[14px] font-medium text-white/90",
              isBusy && "shimmer-text",
            )}
          >
            {liveTitle}
          </motion.span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="mr-1 font-mono text-[12px] text-white/50 tabular-nums">
            {elapsedSec}
            <span className="text-white/30">s</span>
          </span>

          {isBusy && (
            <motion.button
              type="button"
              onClick={cancelActiveTask}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-danger/15 px-3 text-[12px] text-danger ring-1 ring-danger/35 transition-colors hover:bg-danger/25 cursor-pointer"
            >
              <Square className="size-3 fill-current" />
              <span className="hidden sm:inline">停止</span>
            </motion.button>
          )}

          <motion.button
            type="button"
            onClick={triggerUnknownPreview}
            title="演示：上游结果不明时的防双扣熔断"
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-[12px] text-white/60 ring-1 ring-white/10 transition-colors hover:bg-warn/15 hover:text-warn hover:ring-warn/40 cursor-pointer"
          >
            <ShieldAlert className="size-3.5" strokeWidth={1.8} />
            <span className="hidden sm:inline">熔断</span>
          </motion.button>

          <motion.button
            type="button"
            onClick={() => setDagExpanded(!dagExpanded)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-[12px] text-white/60 ring-1 ring-white/10 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <GitBranch className="size-3.5" strokeWidth={1.8} />
            <span className="hidden sm:inline">流程</span>
            <ChevronUp
              className={cn(
                "size-3.5 transition-transform duration-300",
                !dagExpanded && "rotate-180",
              )}
            />
          </motion.button>
        </div>

        {isBusy && (
          <span className="sweep-line pointer-events-none absolute right-0 -bottom-px left-0 h-[2px]" />
        )}
      </div>

      {/* Scroll body: 1. Workflow (Top) → 2. Big Result/Progress Stage (Middle) → 3. Log (Bottom) */}
      <div className="stage-scroll relative flex-1 overflow-y-auto">
        <AnimatePresence initial={false}>
          {dagExpanded && dagNodes.length > 0 && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={MANUS_SPRING}
              className="overflow-hidden"
            >
              <DagRibbon name={dagName} nodes={dagNodes} edges={dagEdges} />
            </motion.div>
          )}
        </AnimatePresence>

        <WorkflowPlanBar />

        <StageSpotlight />

        <StepTimeline />

        {/* 作品集暂时注释保留，后续按需开启 */}
        {/* <ArtifactShowcase /> */}
      </div>
    </section>
  );
}
