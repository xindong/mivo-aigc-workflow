import { cn } from "@/lib/utils";
import { selectActiveTask, useStudioStore } from "@/store/studio-store";
import { DagRibbon } from "./DagRibbon";
import { StageSpotlight } from "./StageSpotlight";
import { StepTimeline } from "./StepTimeline";
import { WorkflowPlanBar } from "./WorkflowPlanBar";

export function GenerationTheater() {
  const activeTask = useStudioStore(selectActiveTask);

  const liveStatus = activeTask?.liveStatus ?? "idle";
  const dagName = activeTask?.dagName ?? "";
  const dagNodes = activeTask?.dagNodes ?? [];
  const dagEdges = activeTask?.dagEdges ?? [];
  const isBusy = liveStatus === "planning" || liveStatus === "running";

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

      {isBusy && (
        <span className="sweep-line pointer-events-none absolute top-0 right-0 left-0 z-20 h-[2px]" />
      )}

      {/*
        两组内容：
        A = 顶部流程图 + 结果大卡片；B = 执行日志。
        容器够宽（≥ 1000px）时 A、B 左右并排、各自独立滚动；不够宽时 B 挤到 A 下面，整体一起滚动。
      */}
      <div className="stage-scroll @container relative min-h-0 flex-1 overflow-y-auto @[1000px]:overflow-hidden">
        <div className="grid grid-cols-1 @[1000px]:h-full @[1000px]:grid-cols-[minmax(0,1.6fr)_minmax(340px,1fr)]">
          <div className="stage-scroll min-w-0 @[1000px]:min-h-0 @[1000px]:overflow-y-auto">
            {dagNodes.length > 0 && <DagRibbon name={dagName} nodes={dagNodes} edges={dagEdges} />}
            <WorkflowPlanBar />
            <StageSpotlight />
          </div>

          <div className="stage-scroll min-w-0 @[1000px]:min-h-0 @[1000px]:overflow-y-auto @[1000px]:border-l @[1000px]:border-white/[0.07]">
            <StepTimeline />
          </div>
        </div>
      </div>
    </section>
  );
}
