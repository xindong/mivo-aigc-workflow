import { cn } from "@/lib/utils";
import { selectActiveTask, useStudioStore } from "@/store/studio-store";
import { GitBranch, Loader2, Play, RotateCcw, Send, Sparkles } from "lucide-react";
import { type FormEvent, useState } from "react";

export function WorkflowPlanBar() {
  const activeTask = useStudioStore(selectActiveTask);
  const { confirmPlannedWorkflow, revisePlannedWorkflow, fallbackPlannedToSingle } =
    useStudioStore();

  const [instruction, setInstruction] = useState("");

  if (!activeTask || activeTask.liveStatus !== "awaiting_confirm" || !activeTask.plannedWorkflow) {
    return null;
  }

  const draft = activeTask.plannedWorkflow;
  const revising = Boolean(activeTask.revisingPlan);
  const workNodes = draft.spec.nodes.filter((n) => n.type !== "start" && n.type !== "end");

  const handleRevise = async (e: FormEvent) => {
    e.preventDefault();
    const clean = instruction.trim();
    if (!clean || revising) return;
    setInstruction("");
    await revisePlannedWorkflow(clean, activeTask.id);
  };

  return (
    <div className="px-4 pt-4 sm:px-6">
      <div className="mx-auto max-w-[920px] rounded-[20px] border border-primary/35 bg-white/[0.04] p-4 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.75)] backdrop-blur-md">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-primary/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-lavender">
                <GitBranch className="size-3" />
                AUTO WORKFLOW
              </span>
              <span className="rounded-md bg-mint/15 px-2 py-0.5 font-mono text-[10px] text-mint">
                0 扣费预演 · 共 {workNodes.length} 步
              </span>
              {draft.isSandbox && (
                <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white/60">
                  SANDBOX
                </span>
              )}
            </div>
            <h3 className="mt-2 text-[15px] font-semibold text-white">
              {draft.spec.meta.name || "动态规划工作流"}
            </h3>
            <p className="mt-1 text-[12.5px] leading-relaxed text-white/70">{draft.summary}</p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={revising}
              onClick={() => void fallbackPlannedToSingle(activeTask.id)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 text-[12px] font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-45"
            >
              <RotateCcw className="size-3.5" />
              <span>改走单步</span>
            </button>
            <button
              type="button"
              disabled={revising}
              onClick={() => void confirmPlannedWorkflow(activeTask.id)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-4 text-[12px] font-semibold text-white transition-colors hover:bg-primary-strong active:bg-primary-deep disabled:opacity-45"
            >
              <Play className="size-3.5 fill-current" />
              <span>确认执行</span>
            </button>
          </div>
        </div>

        {/* Step breakdown chips */}
        {workNodes.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {workNodes.map((n, idx) => (
              <div
                key={n.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/25 px-2.5 py-1 text-[11px]"
              >
                <span className="font-mono text-[10px] text-white/40">{idx + 1}.</span>
                <span className="font-medium text-white/90">{n.title || n.id}</span>
                <span className="font-mono text-[10px] text-lavender/80">
                  {n.type === "llm" ? "llm" : (n.target ?? n.outputKind ?? "generate")}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Conversational DAG revision bar */}
        <form
          onSubmit={(e) => void handleRevise(e)}
          className="mt-3.5 flex items-center gap-2 border-t border-white/[0.08] pt-3"
        >
          <Sparkles className="size-3.5 shrink-0 text-lavender" />
          <input
            type="text"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            disabled={revising}
            placeholder="对流程不满意？直接说怎么改（如：最后改用 Seedance 2.5 生成 10 秒视频 / 增加超清放大）…"
            className="h-8 min-w-0 flex-1 rounded-lg border border-white/12 bg-black/30 px-3 text-[12px] text-white placeholder:text-white/35 focus:border-primary/60 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!instruction.trim() || revising}
            className={cn(
              "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[11.5px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
              "border-primary/40 bg-primary/15 text-lavender hover:bg-primary/25 hover:text-white",
            )}
          >
            {revising ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3" />}
            <span>调整流程</span>
          </button>
        </form>
      </div>
    </div>
  );
}
