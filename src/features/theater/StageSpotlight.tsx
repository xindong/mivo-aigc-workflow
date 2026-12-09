import { GenerativeArt } from "@/components/fx/GenerativeArt";
import { StageMediaView, ThumbMediaView } from "@/components/fx/RealMediaView";
import { RevealEffects } from "@/components/fx/RevealEffects";
import { cn } from "@/lib/utils";
import { selectActiveTask, useStudioStore } from "@/store/studio-store";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Expand,
  LayoutGrid,
  Music2,
  RectangleHorizontal,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatePresence, LayoutGroup, motion, useSpring, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";

const DEVELOP_PALETTE: [string, string, string] = ["#110e2a", "#745ef5", "#58e0d1"];

/** High-damping spring for shared-element card expand/collapse — crisp, zero vertical bounce. */
const STAGE_SPRING = {
  type: "spring" as const,
  stiffness: 360,
  damping: 34,
  mass: 0.85,
};

function ProgressNumber({ value }: { value: number }) {
  const spring = useSpring(0, { stiffness: 60, damping: 18 });
  const text = useTransform(spring, (v) => Math.round(v).toString());
  useEffect(() => {
    spring.set(value);
  }, [spring, value]);
  return <motion.span>{text}</motion.span>;
}

export function StageSpotlight() {
  const activeTask = useStudioStore(selectActiveTask);
  const { lightboxId, setLightboxId, setInspectedNodeId, setActiveArtifactId, submitPrompt } =
    useStudioStore();

  const [viewMode, setViewMode] = useState<"focus" | "grid">("focus");
  const [fromGrid, setFromGrid] = useState(false);
  const [copied, setCopied] = useState(false);

  const liveStatus = activeTask?.liveStatus ?? "idle";
  const dagNodes = activeTask?.dagNodes ?? [];
  const inspectedNodeId = activeTask?.inspectedNodeId ?? null;
  const allOutputs = activeTask?.outputs ?? [];

  const inspectedNode = inspectedNodeId
    ? dagNodes.find((n) => n.id === inspectedNodeId)
    : undefined;

  const visibleOutputs = inspectedNodeId
    ? allOutputs.filter((o) => o.nodeId === inspectedNodeId)
    : allOutputs;

  const currentIdx = Math.max(
    0,
    visibleOutputs.findIndex((o) => o.id === activeTask?.activeArtifactId),
  );
  const hero = visibleOutputs[currentIdx] ?? visibleOutputs[0];
  const hasMultiple = visibleOutputs.length > 1;

  // 若用户切到单结果节点，自动回到聚焦态
  useEffect(() => {
    if (visibleOutputs.length <= 1 && viewMode === "grid") {
      setViewMode("focus");
    }
  }, [visibleOutputs.length, viewMode]);

  // 键盘左右键快速在多结果之间切换
  useEffect(() => {
    if (!hasMultiple || viewMode !== "focus") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowLeft") {
        const prev =
          visibleOutputs[(currentIdx - 1 + visibleOutputs.length) % visibleOutputs.length];
        if (prev) setActiveArtifactId(prev.id);
      } else if (e.key === "ArrowRight") {
        const next = visibleOutputs[(currentIdx + 1) % visibleOutputs.length];
        if (next) setActiveArtifactId(next.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hasMultiple, viewMode, visibleOutputs, currentIdx, setActiveArtifactId]);

  // Lightbox Escape / Left / Right
  const lightboxArt = allOutputs.find((o) => o.id === lightboxId) ?? null;
  useEffect(() => {
    if (!lightboxArt) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxId(null);
      if (visibleOutputs.length > 1 && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        const idx = visibleOutputs.findIndex((o) => o.id === lightboxArt.id);
        if (idx === -1) return;
        const nextIdx =
          e.key === "ArrowRight"
            ? (idx + 1) % visibleOutputs.length
            : (idx - 1 + visibleOutputs.length) % visibleOutputs.length;
        const target = visibleOutputs[nextIdx];
        if (target) setLightboxId(target.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxArt, visibleOutputs, setLightboxId]);

  const busy = liveStatus === "planning" || liveStatus === "running";
  const work = dagNodes.filter((n) => n.kind !== "start" && n.kind !== "end");
  const done = work.filter((n) => n.status === "succeeded" || n.status === "cached").length;
  const running = work.some((n) => n.status === "running") ? 0.5 : 0;
  const pct =
    liveStatus === "planning"
      ? 6
      : work.length > 0
        ? Math.min(98, Math.round(((done + running) / work.length) * 100))
        : 12;

  const inspectedTextOutput =
    inspectedNode?.kind === "llm" && activeTask
      ? activeTask.nodeTextOutputs[inspectedNode.id]
      : undefined;

  const inspectedNodeRunning =
    inspectedNode && (inspectedNode.status === "running" || inspectedNode.status === "queued");
  const showStartInputs = inspectedNode?.kind === "start" && Boolean(activeTask);
  const showTextPanel = !showStartInputs && Boolean(inspectedTextOutput) && !inspectedNodeRunning;
  const showDeveloping =
    !showStartInputs &&
    !showTextPanel &&
    (Boolean(inspectedNodeRunning) || !hero || (busy && !inspectedNodeId));

  const goPrev = () => {
    setFromGrid(false);
    const prev = visibleOutputs[(currentIdx - 1 + visibleOutputs.length) % visibleOutputs.length];
    if (prev) setActiveArtifactId(prev.id);
  };
  const goNext = () => {
    setFromGrid(false);
    const next = visibleOutputs[(currentIdx + 1) % visibleOutputs.length];
    if (next) setActiveArtifactId(next.id);
  };

  const copyText = (content: string) => {
    void navigator.clipboard?.writeText(content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  // ── 结果揭示特效：新产物出现 → 模糊显影 + 光扫；工作流整体完成 → 再加光晕与星屑 ──
  const seenRef = useRef<{ task: string; ids: Set<string>; status: string }>({
    task: "",
    ids: new Set(),
    status: "idle",
  });
  const [revealIds, setRevealIds] = useState<Set<string>>(new Set());
  const [finalKey, setFinalKey] = useState<number | null>(null);
  const [revealKey, setRevealKey] = useState(0);
  const revealTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!activeTask) return;
    const seen = seenRef.current;
    if (seen.task !== activeTask.id) {
      seenRef.current = {
        task: activeTask.id,
        ids: new Set(activeTask.outputs.map((o) => o.id)),
        status: activeTask.liveStatus,
      };
      return;
    }
    const fresh = activeTask.outputs.filter((o) => !seen.ids.has(o.id));
    for (const o of fresh) seen.ids.add(o.id);
    const justFinished =
      (seen.status === "running" || seen.status === "planning") &&
      activeTask.liveStatus === "succeeded";
    seen.status = activeTask.liveStatus;
    if (fresh.length === 0 && !justFinished) return;
    setRevealIds(new Set(fresh.map((o) => o.id)));
    setRevealKey((k) => k + 1);
    if (justFinished) setFinalKey(Date.now());
    window.clearTimeout(revealTimer.current);
    revealTimer.current = window.setTimeout(() => {
      setRevealIds(new Set());
      setFinalKey(null);
    }, 1500);
  }, [activeTask]);

  useEffect(() => () => window.clearTimeout(revealTimer.current), []);

  const stageGroupId = `stage-${activeTask?.id ?? "none"}-${inspectedNodeId ?? "all"}`;

  // 等待用户确认动态工作流期间隐藏空进度卡片，让 DAG 与确认面板成为视觉焦点
  if (liveStatus === "awaiting_confirm" && visibleOutputs.length === 0) {
    return null;
  }

  return (
    <>
      <div className="px-4 pt-4 sm:px-6">
        <div className="relative mx-auto aspect-[16/10] w-full max-w-[920px] overflow-hidden rounded-[24px] bg-stage-2 shadow-[0_40px_80px_-40px_rgba(0,0,0,0.9)] ring-1 ring-white/10 sm:aspect-[16/9]">
          {/* Top-left floating scope pill */}
          <div className="pointer-events-none absolute top-3.5 left-3.5 z-30 flex items-center gap-2">
            {inspectedNode ? (
              <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-black/72 py-1 pr-1.5 pl-3 text-[12px] text-white/90 ring-1 ring-primary/50">
                <span className="size-1.5 rounded-full bg-lavender" />
                <span className="font-medium">{inspectedNode.title}</span>
                {visibleOutputs.length > 0 && (
                  <span className="font-mono text-[10.5px] text-white/55">
                    {visibleOutputs.length}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setInspectedNodeId(null)}
                  title="返回全部结果"
                  className="ml-0.5 flex size-5 cursor-pointer items-center justify-center rounded-full bg-white/12 text-white/80 hover:bg-white/25 hover:text-white"
                >
                  <X className="size-3" />
                </button>
              </div>
            ) : (
              hasMultiple &&
              !showDeveloping && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-black/68 px-3 py-1 font-mono text-[11px] text-white/85 ring-1 ring-white/15">
                  <span>
                    {viewMode === "focus"
                      ? `${currentIdx + 1} / ${visibleOutputs.length}`
                      : `${visibleOutputs.length} 项结果`}
                  </span>
                </div>
              )
            )}
            {!showDeveloping &&
              !showTextPanel &&
              !showStartInputs &&
              viewMode === "focus" &&
              hero && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-black/68 px-2.5 py-1 font-mono text-[10.5px] text-white/80 ring-1 ring-white/12">
                  <span className="text-lavender">{hero.ratio}</span>
                  {hero.dimensions && (
                    <>
                      <span className="text-white/30">·</span>
                      <span>{hero.dimensions}</span>
                    </>
                  )}
                </div>
              )}
          </div>

          {/* Top-right Focus / Compare Grid switcher */}
          {hasMultiple && !showDeveloping && !showTextPanel && !showStartInputs && (
            <div className="absolute top-3.5 right-3.5 z-30 inline-flex items-center gap-0.5 rounded-full bg-black/72 p-1 ring-1 ring-white/15">
              <button
                type="button"
                onClick={() => {
                  setFromGrid(true);
                  setViewMode("focus");
                }}
                title="单图聚焦 + 胶片切换"
                className={cn(
                  "inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition-colors",
                  viewMode === "focus"
                    ? "bg-primary text-white shadow-sm"
                    : "text-white/65 hover:text-white",
                )}
              >
                <RectangleHorizontal className="size-3.5" />
                <span className="hidden sm:inline">聚焦</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                title="多图并排对比"
                className={cn(
                  "inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition-colors",
                  viewMode === "grid"
                    ? "bg-primary text-white shadow-sm"
                    : "text-white/65 hover:text-white",
                )}
              >
                <LayoutGrid className="size-3.5" />
                <span className="hidden sm:inline">对比</span>
              </button>
            </div>
          )}

          <LayoutGroup id={stageGroupId}>
            {showStartInputs && activeTask ? (
              /* Start Node Pre-Flight Inputs Manifest */
              <motion.div
                key={`start-inputs-${activeTask.id}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.18 }}
                className="stage-scroll absolute inset-0 overflow-y-auto bg-gradient-to-br from-stage-2 via-stage-3 to-[#16122c] p-6 pt-14"
              >
                <div className="mx-auto flex w-full max-w-[700px] flex-col gap-4">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-8 items-center justify-center rounded-[10px] bg-primary/20 text-lavender ring-1 ring-primary/35">
                      <SlidersHorizontal className="size-4" />
                    </span>
                    <div>
                      <div className="text-[15px] font-semibold text-white">
                        本轮前置素材与输入参数
                      </div>
                      <div className="font-mono text-[10.5px] text-white/45">
                        {activeTask.targetLabel} · {activeTask.createdAt}
                      </div>
                    </div>
                  </div>

                  {activeTask.slotAssets.length > 0 && (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      {activeTask.slotAssets.map((slot) => (
                        <div
                          key={slot.slotKey}
                          className="flex items-center gap-2.5 rounded-[14px] bg-black/35 p-2.5 ring-1 ring-white/10"
                        >
                          {slot.mediaKind === "image" ? (
                            <img
                              src={slot.url}
                              alt={slot.name}
                              className="size-12 shrink-0 rounded-[10px] object-cover ring-1 ring-white/12"
                            />
                          ) : (
                            <span className="flex size-12 shrink-0 items-center justify-center rounded-[10px] bg-primary/25 text-lavender ring-1 ring-primary/35">
                              <Music2 className="size-5" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-[12px] font-medium text-white">
                                {slot.slotLabel}
                              </span>
                              <span className="rounded bg-white/10 px-1 py-px font-mono text-[8.5px] text-lavender">
                                {slot.source === "preset" ? "预制" : "本地"}
                              </span>
                            </div>
                            <div className="truncate text-[11px] text-white/60">{slot.name}</div>
                            {slot.meta && (
                              <div className="truncate font-mono text-[9.5px] text-white/40">
                                {slot.meta}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {Object.keys(activeTask.params).length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(activeTask.params).map(([k, v]) => (
                        <span
                          key={k}
                          className="inline-flex items-center gap-1.5 rounded-full bg-black/40 px-3 py-1 text-[12px] text-white/85 ring-1 ring-white/12"
                        >
                          <span className="font-mono text-[10.5px] text-white/45">{k}</span>
                          <span className="font-medium text-lavender">{v}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="rounded-[14px] bg-black/30 p-3.5 text-[13px] leading-relaxed text-white/80 ring-1 ring-white/[0.08]">
                    <div className="mb-1 font-mono text-[10px] tracking-[0.12em] text-white/40 uppercase">
                      导演补充 / PROMPT
                    </div>
                    {activeTask.prompt || "（零 Prompt · 纯素材与选项驱动）"}
                  </div>
                </div>
              </motion.div>
            ) : showTextPanel && inspectedTextOutput ? (
              /* LLM Node structured text output view */
              <motion.div
                key={`text-${inspectedNode?.id}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.18 }}
                className="stage-scroll absolute inset-0 flex flex-col justify-between overflow-y-auto bg-gradient-to-br from-stage-2 via-stage-3 to-[#16122c] p-6 pt-14"
              >
                <div className="mx-auto flex w-full max-w-[680px] flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex size-7 items-center justify-center rounded-[9px] bg-primary/20 text-lavender ring-1 ring-primary/35">
                        <Sparkles className="size-3.5" />
                      </span>
                      <div>
                        <div className="text-[15px] font-semibold text-white">
                          {inspectedTextOutput.title}
                        </div>
                        <div className="font-mono text-[10.5px] text-white/45">
                          {inspectedTextOutput.model} · {inspectedTextOutput.createdAt}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(inspectedTextOutput.content)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-white/10 px-3 text-[12px] text-white/85 ring-1 ring-white/15 transition-colors hover:bg-primary hover:ring-primary"
                    >
                      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                      <span>{copied ? "已复制" : "复制"}</span>
                    </button>
                  </div>

                  <div className="space-y-2 rounded-[16px] bg-black/30 p-4 text-[13.5px] leading-relaxed whitespace-pre-line text-white/85 ring-1 ring-white/[0.08]">
                    {inspectedTextOutput.content}
                  </div>
                </div>
              </motion.div>
            ) : showDeveloping ? (
              /* Developing / Progress stage */
              <motion.div
                key={`dev-${activeTask?.id ?? "none"}-${inspectedNodeId ?? "all"}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.22 }}
                className="absolute inset-0"
              >
                <div className="develop-breathe absolute inset-0">
                  <GenerativeArt
                    seed={activeTask?.id ?? "seed"}
                    palette={DEVELOP_PALETTE}
                    accent="#ffbe72"
                    style="bloom"
                    animate={false}
                  />
                </div>
                {busy && (
                  <div className="develop-scan absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-transparent via-white/20 to-transparent" />
                )}

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <div className="font-serif text-[clamp(60px,10vw,118px)] leading-none tracking-[-0.04em] text-white/95 tabular-nums">
                    <ProgressNumber value={busy || liveStatus === "unknown" ? pct : 0} />
                    <span className="text-[0.4em] text-white/60">%</span>
                  </div>
                  <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-black/55 px-3.5 py-1.5 text-[12.5px] text-white/85 ring-1 ring-white/15">
                    <span
                      className={cn(
                        "size-1.5 rounded-full",
                        busy
                          ? "orb-breathe bg-sun"
                          : liveStatus === "unknown"
                            ? "bg-warn"
                            : "bg-white/50",
                      )}
                    />
                    {inspectedNode && inspectedNodeRunning
                      ? `${inspectedNode.title} · ${inspectedNode.status === "running" ? "正在生成…" : "排队等待前序节点…"}`
                      : busy
                        ? liveStatus === "planning"
                          ? "正在构思并编排链路…"
                          : activeTask?.liveTitle || "正在显影，细节逐渐浮现…"
                        : liveStatus === "unknown"
                          ? "已暂停 · 等待确认放行"
                          : "等待开始"}
                  </div>
                </div>
              </motion.div>
            ) : viewMode === "grid" && hasMultiple ? (
              /* Multi-result Compare Grid — zero y-shift, shared layoutId on each media box */
              <div
                key="compare-grid"
                className="stage-scroll absolute inset-0 overflow-y-auto bg-stage-2 p-4 pt-14"
              >
                <div
                  className={cn(
                    "grid gap-3",
                    visibleOutputs.length === 2
                      ? "h-full grid-cols-1 sm:grid-cols-2"
                      : "grid-cols-2 sm:grid-cols-3",
                  )}
                >
                  {visibleOutputs.map((art, i) => {
                    const isCurrent = art.id === hero?.id;
                    return (
                      <button
                        key={art.id}
                        type="button"
                        onClick={() => {
                          setFromGrid(true);
                          setActiveArtifactId(art.id);
                          setViewMode("focus");
                        }}
                        className={cn(
                          "group relative cursor-pointer overflow-hidden rounded-[16px] bg-stage-3 text-left ring-1 transition-[box-shadow,border-color] duration-200",
                          visibleOutputs.length === 2 ? "min-h-[200px]" : "aspect-[4/3]",
                          isCurrent
                            ? "ring-primary shadow-[0_0_0_2px_rgba(116,94,245,0.45)]"
                            : "ring-white/12 hover:ring-white/40",
                        )}
                      >
                        <motion.div
                          layoutId={`stage-media-${art.id}`}
                          transition={STAGE_SPRING}
                          className="absolute inset-0 overflow-hidden rounded-[16px]"
                        >
                          <ThumbMediaView art={art} mode="grid" className="absolute inset-0" />
                        </motion.div>
                        <span className="pointer-events-none absolute top-2 left-2 z-20 rounded-full bg-black/72 px-2 py-0.5 font-mono text-[10px] text-white/90 ring-1 ring-white/15">
                          #{i + 1} · {art.ratio}
                        </span>
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/88 via-black/40 to-transparent p-2.5 pt-8">
                          <div className="truncate text-[12px] font-medium text-white">
                            {art.title}
                          </div>
                          <div className="truncate font-mono text-[9.5px] text-white/60">
                            {art.dimensions ?? art.meta}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Hero Focus View — expands in-place from the clicked grid card via shared layoutId */
              hero && (
                <div key="focus-stage" className="group absolute inset-0">
                  <AnimatePresence initial={false}>
                    <motion.div
                      key={hero.id}
                      layoutId={`stage-media-${hero.id}`}
                      initial={fromGrid ? false : { opacity: 0, scale: 0.985 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={STAGE_SPRING}
                      className="absolute inset-0 overflow-hidden rounded-[24px]"
                    >
                      <div
                        key={revealIds.has(hero.id) ? `reveal-${revealKey}` : "still"}
                        className={cn("absolute inset-0", revealIds.has(hero.id) && "reveal-in")}
                      >
                        <StageMediaView art={hero} />
                      </div>
                    </motion.div>
                  </AnimatePresence>

                  {/* Prev / Next arrows for multi-result focus */}
                  {hasMultiple && (
                    <>
                      <motion.button
                        type="button"
                        onClick={goPrev}
                        aria-label="上一个结果"
                        className="absolute top-1/2 left-3 z-20 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/68 text-white/90 ring-1 ring-white/20 transition-colors hover:bg-primary hover:ring-primary"
                      >
                        <ChevronLeft className="size-4" />
                      </motion.button>
                      <motion.button
                        type="button"
                        onClick={goNext}
                        aria-label="下一个结果"
                        className="absolute top-1/2 right-3 z-20 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/68 text-white/90 ring-1 ring-white/20 transition-colors hover:bg-primary hover:ring-primary"
                      >
                        <ChevronRight className="size-4" />
                      </motion.button>
                    </>
                  )}

                  {/* Bottom bar: Caption + Floating Filmstrip + Quick actions */}
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2, delay: 0.04 }}
                    className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-end justify-between gap-2.5 bg-gradient-to-t from-black/88 via-black/45 to-transparent px-4 pt-8 pb-3.5 sm:px-5"
                  >
                    <div className="pointer-events-auto max-w-[260px] min-w-0 sm:max-w-[300px]">
                      <div className="truncate font-serif text-[20px] leading-tight text-white sm:text-[23px]">
                        {hero.title}
                      </div>
                      <div className="truncate font-mono text-[10.5px] text-white/60">
                        {hero.meta}
                      </div>
                    </div>

                    {/* Floating Filmstrip dock when >= 2 results */}
                    {hasMultiple && (
                      <div className="pointer-events-auto stage-scroll order-3 flex w-full max-w-full items-center gap-1.5 overflow-x-auto pt-1 sm:order-none sm:w-auto sm:max-w-[400px] sm:pt-0">
                        <div className="inline-flex items-center gap-1.5 rounded-[14px] bg-black/72 p-1.5 ring-1 ring-white/15">
                          {visibleOutputs.map((item, idx) => {
                            const selected = item.id === hero.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  setFromGrid(false);
                                  setActiveArtifactId(item.id);
                                }}
                                title={`${item.title} (${item.ratio})`}
                                className={cn(
                                  "relative h-9 w-13 shrink-0 cursor-pointer overflow-hidden rounded-[8px] bg-stage-3 ring-1 transition-[opacity,box-shadow] duration-150",
                                  selected
                                    ? "ring-2 ring-primary shadow-[0_0_12px_rgba(116,94,245,0.75)]"
                                    : "opacity-70 ring-white/15 hover:opacity-100",
                                )}
                              >
                                <ThumbMediaView art={item} mode="strip" />
                                <span className="pointer-events-none absolute right-0.5 bottom-0.5 rounded bg-black/72 px-1 font-mono text-[8px] font-semibold text-white">
                                  {item.variantLabel ?? idx + 1}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="pointer-events-auto flex items-center gap-1.5">
                      {[
                        { Icon: Expand, label: "放大", onClick: () => setLightboxId(hero.id) },
                        {
                          Icon: RefreshCw,
                          label: "再生成一版（新建任务）",
                          onClick: () =>
                            activeTask &&
                            void submitPrompt({
                              prompt: activeTask.prompt,
                              target: activeTask.target,
                              params: activeTask.params,
                              slotAssets: activeTask.slotAssets,
                            }),
                        },
                      ].map(({ Icon, label, onClick }) => (
                        <motion.button
                          key={label}
                          type="button"
                          onClick={onClick}
                          title={label}
                          aria-label={label}
                          className="flex size-10 cursor-pointer items-center justify-center rounded-full bg-black/68 text-white ring-1 ring-white/25 transition-colors hover:bg-primary hover:ring-primary"
                        >
                          <Icon className="size-4" strokeWidth={1.9} />
                        </motion.button>
                      ))}
                    </div>
                  </motion.div>
                </div>
              )
            )}
          </LayoutGroup>

          {(revealIds.size > 0 || finalKey !== null) && !showDeveloping && (
            <RevealEffects key={`fx-${revealKey}`} final={finalKey !== null && !inspectedNodeId} />
          )}
        </div>
      </div>

      {/* Standalone Lightbox — pure in-place scale + opacity, zero vertical jump */}
      <AnimatePresence>
        {lightboxArt && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setLightboxId(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-4 sm:p-10"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={STAGE_SPRING}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[1100px]"
            >
              <div className="relative aspect-video w-full overflow-hidden rounded-[24px] bg-stage-2 shadow-[0_60px_120px_-30px_rgba(0,0,0,1)] ring-1 ring-white/15">
                <StageMediaView art={lightboxArt} isLightbox />
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 px-1">
                <div className="min-w-0">
                  <div className="font-serif text-[26px] leading-tight text-white">
                    {lightboxArt.title}
                  </div>
                  <div className="truncate font-mono text-[11px] text-white/50">
                    {lightboxArt.meta} · {lightboxArt.createdAt}
                  </div>
                </div>
                <motion.button
                  type="button"
                  whileHover={{ rotate: 90 }}
                  onClick={() => setLightboxId(null)}
                  aria-label="关闭"
                  className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-canvas"
                >
                  <X className="size-5" strokeWidth={2} />
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
