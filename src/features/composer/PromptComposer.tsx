import { CAPABILITY_PRESETS } from "@/lib/mock-catalog";
import { cn } from "@/lib/utils";
import {
  getActiveWorkflow,
  getMissingRequiredSlots,
  getPromptMode,
  getSubmitValidation,
  getTargetLabel,
  useStudioStore,
} from "@/store/studio-store";
import {
  ArrowUp,
  ChevronDown,
  Cloud,
  GitBranch,
  ImagePlus,
  Layers,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ChangeEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { CapabilityPicker } from "./CapabilityPicker";
import { CompactPrepDrawer, WorkflowAssetStrip, WorkflowOptionChips } from "./WorkflowPrepPanel";

const HERO_PHRASES = [
  "一只穿宇航服的柴犬，漂浮在粉色星云里…",
  "把这张商品图变成 5 秒的电影感推镜短片…",
  "雨夜东京小巷，霓虹倒影，王家卫色调…",
  "为我的播客生成一段温暖的开场氛围音…",
  "一只陶土质感的小鹿，导出可用的 3D 模型…",
];

function useTypewriter(phrases: string[], enabled: boolean): string {
  const [text, setText] = useState("");
  useEffect(() => {
    if (!enabled) return;
    let phrase = 0;
    let char = 0;
    let deleting = false;
    let timer = 0;
    const tick = () => {
      const current = phrases[phrase] ?? "";
      if (!deleting) {
        char += 1;
        setText(current.slice(0, char));
        if (char >= current.length) {
          deleting = true;
          timer = window.setTimeout(tick, 1800);
          return;
        }
        timer = window.setTimeout(tick, 55 + Math.random() * 60);
      } else {
        char -= 2;
        setText(current.slice(0, Math.max(0, char)));
        if (char <= 0) {
          deleting = false;
          phrase = (phrase + 1) % phrases.length;
          timer = window.setTimeout(tick, 380);
          return;
        }
        timer = window.setTimeout(tick, 22);
      }
    };
    timer = window.setTimeout(tick, 600);
    return () => window.clearTimeout(timer);
  }, [phrases, enabled]);
  return text;
}

interface PromptComposerProps {
  compact?: boolean;
}

export function PromptComposer({ compact = false }: PromptComposerProps) {
  const {
    prompt,
    target,
    autoWorkflow,
    quickParams,
    slotValues,
    attachments,
    setPrompt,
    setTarget,
    setAutoWorkflowEnabled,
    setAutoWorkflowMode,
    setQuickParam,
    addAttachment,
    removeAttachment,
    openMivoPicker,
    submitPrompt,
  } = useStudioStore();

  const [pickerOpen, setPickerOpen] = useState(false);
  const [compactPrepOpen, setCompactPrepOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const compactPrepRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!compactPrepOpen) return;
    const onDown = (e: MouseEvent) => {
      if (compactPrepRef.current && !compactPrepRef.current.contains(e.target as Node)) {
        setCompactPrepOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [compactPrepOpen]);

  const hasText = prompt.trim().length > 0;
  const activeCap =
    target.type === "capability" ? CAPABILITY_PRESETS.find((c) => c.id === target.id) : undefined;
  const activeWf = getActiveWorkflow(target);
  const promptMode = getPromptMode(target);
  const missingSlots = getMissingRequiredSlots(target, slotValues);

  const wfSlots = activeWf?.inputSlots ?? [];
  const wfOptions = activeWf?.inputOptions ?? [];
  const hasWfPrep = Boolean(activeWf && (wfSlots.length > 0 || wfOptions.length > 0));
  const filledSlotCount = wfSlots.filter((s) => Boolean(slotValues[s.key])).length;

  const submitValidation = getSubmitValidation({
    target,
    prompt,
    slotValues,
    quickParams,
  });
  const canSubmit = submitValidation.canSubmit;

  const typed = useTypewriter(
    HERO_PHRASES,
    !compact && !hasText && !focused && promptMode === "required",
  );
  const lit = focused || hasText;

  const onFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        addAttachment({
          id: crypto.randomUUID(),
          name: file.name,
          previewUrl: reader.result,
          source: "upload",
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSubmit = () => {
    if (!canSubmit) return;
    setCompactPrepOpen(false);
    void submitPrompt();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const submitLabel = !submitValidation.canSubmit
    ? (submitValidation.reason ?? "请补齐必填项")
    : promptMode === "none"
      ? "一键开拍"
      : activeWf
        ? "启动管线"
        : "生成";

  const optionPreview = wfOptions
    .slice(0, 2)
    .map((o) => quickParams[o.key] ?? o.defaultValue)
    .join(" · ");

  return (
    <div className="relative">
      {/* Compact-mode upward drawer for editing workflow slots & options */}
      {compact && activeWf && hasWfPrep && (
        <div ref={compactPrepRef} className="relative">
          <AnimatePresence>
            {compactPrepOpen && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 bottom-[calc(100%+6px)] left-0 z-50 max-h-[65vh] overflow-y-auto rounded-[12px] border border-line-strong bg-surface shadow-[0_28px_70px_-20px_rgba(0,0,0,0.92)]"
              >
                <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
                  <span className="text-[12.5px] font-semibold text-ink">
                    {activeWf.name} · 素材与选项
                  </span>
                  <button
                    type="button"
                    onClick={() => setCompactPrepOpen(false)}
                    aria-label="收起配置"
                    className="flex size-6 cursor-pointer items-center justify-center rounded-full bg-white/[0.08] text-ink-secondary hover:bg-white/15 hover:text-ink"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
                <CompactPrepDrawer workflow={activeWf} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      <div
        className={cn(
          "relative border bg-surface/96 shadow-[0_22px_55px_-28px_rgba(0,0,0,0.75)] transition-colors duration-150",
          compact ? "rounded-[12px]" : "rounded-[16px]",
          lit ? "border-primary/55" : "border-line-strong",
        )}
      >
        <div className="relative">
          {/* Compact-mode summary strip */}
          {compact && activeWf && hasWfPrep && (
            <div className="flex items-center justify-between gap-2 border-b border-line/80 px-2.5 py-1.5">
              <div className="flex min-w-0 items-center gap-1.5 text-[11.5px]">
                {wfSlots.length > 0 && (
                  <span
                    className={cn(
                      "shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px]",
                      missingSlots.length > 0 ? "bg-warn/20 text-warn" : "bg-mint/15 text-mint",
                    )}
                  >
                    素材 {filledSlotCount}/{wfSlots.length}
                  </span>
                )}
                {optionPreview && (
                  <span className="truncate text-ink-secondary">{optionPreview}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setCompactPrepOpen((v) => !v)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md bg-primary/15 px-2 py-1 text-[11px] font-medium text-lavender transition-colors hover:bg-primary hover:text-white"
              >
                <SlidersHorizontal className="size-3" />
                配置
              </button>
            </div>
          )}

          {/* Top visual asset strip (shown for any workflow with named slots) */}
          {!compact && activeWf && wfSlots.length > 0 && <WorkflowAssetStrip workflow={activeWf} />}

          {/* Free-form attachments (for auto / single-cap without named slots) */}
          <AnimatePresence initial={false}>
            {wfSlots.length === 0 && attachments.length > 0 && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="flex flex-wrap gap-1.5 overflow-hidden px-3 pt-2.5"
              >
                {attachments.map((asset) => (
                  <motion.span
                    key={asset.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.14 }}
                    className="group/att relative"
                  >
                    <img
                      src={asset.previewUrl}
                      alt={asset.name}
                      className="size-12 rounded-md object-cover shadow-md ring-1 ring-line"
                    />
                    {asset.source === "mivo" && (
                      <span className="pointer-events-none absolute right-0.5 bottom-0.5 rounded bg-primary/85 px-1 py-px font-mono text-[8px] leading-none text-white">
                        Mivo
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => removeAttachment(asset.id)}
                      aria-label="移除"
                      className="absolute -top-1.5 -right-1.5 flex size-5 cursor-pointer items-center justify-center rounded-full bg-ink text-canvas shadow"
                    >
                      <X className="size-3" strokeWidth={2.4} />
                    </button>
                  </motion.span>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Unified Prompt textarea across all 3 promptModes (required / optional / none) */}
          <div
            className={cn(
              "relative px-3.5",
              compact ? "pt-2 pb-1" : promptMode === "required" ? "pt-3 pb-1.5" : "pt-2.5 pb-1.5",
            )}
          >
            {!hasText && (
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute inset-x-3.5 text-ink-muted",
                  compact
                    ? "top-2 truncate text-base leading-5 sm:text-[13px]"
                    : promptMode === "required"
                      ? "top-3 text-base leading-6 sm:text-[15px]"
                      : "top-2.5 text-base leading-relaxed sm:text-[13.5px]",
                )}
              >
                {promptMode === "none" ? (
                  (activeWf?.promptPlaceholder ??
                  "当前工作流仅由上方素材与下方选项驱动，无需输入提示词（此处输入不会参与生成）…")
                ) : promptMode === "optional" ? (
                  (activeWf?.promptPlaceholder ??
                  "导演补充说明（可选），留空将直接按素材与参数开拍…")
                ) : compact || focused ? (
                  compact ? (
                    "创建新任务：描述画面、视频或工作流…"
                  ) : (
                    "描述你脑海里的画面、声音或故事…"
                  )
                ) : (
                  <>
                    {typed}
                    <span className="caret-blink ml-px inline-block h-[1.05em] w-[2px] translate-y-[3px] rounded-full bg-primary" />
                  </>
                )}
              </div>
            )}
            <textarea
              rows={compact ? 2 : promptMode === "required" ? 3 : 2}
              value={prompt}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={onKeyDown}
              aria-label="创作描述"
              className={cn(
                "relative block w-full resize-none bg-transparent text-ink focus:outline-none",
                compact
                  ? "min-h-[44px] text-base leading-5 sm:text-[13px]"
                  : promptMode === "required"
                    ? "min-h-[72px] text-base leading-6 sm:text-[15px]"
                    : "min-h-[56px] text-base leading-relaxed sm:text-[13.5px]",
              )}
            />
          </div>

          {/* Unified Director Bottom Bar */}
          <div className="relative flex items-end justify-between gap-1.5 px-2.5 pt-1.5 pb-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
              {wfSlots.length === 0 && (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={onFilePick}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    aria-label="上传本地参考图"
                    title="上传本地参考图"
                    className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line-strong text-ink-secondary transition-colors hover:bg-rail hover:text-ink"
                  >
                    <ImagePlus className="size-3.5" strokeWidth={1.7} />
                  </button>

                  <button
                    type="button"
                    onClick={() => openMivoPicker({ mode: "attachment", mediaKind: "image" })}
                    aria-label="从 Mivo 资产库选择参考图"
                    title="从 Mivo 资产库选择参考图"
                    className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line-strong text-lavender transition-colors hover:bg-primary/15 hover:text-ink"
                  >
                    <Cloud className="size-3.5" strokeWidth={1.7} />
                  </button>
                </>
              )}

              {/* Target Workflow / Capability Selector */}
              <div className="flex min-w-0 max-w-full items-center rounded-md border border-line-strong sm:relative">
                <button
                  type="button"
                  onClick={() => setPickerOpen((v) => !v)}
                  aria-expanded={pickerOpen}
                  className={cn(
                    "inline-flex h-[26px] min-w-0 cursor-pointer items-center gap-1 rounded-[5px] px-1.5 text-[11px] font-medium transition-colors [&>svg]:shrink-0",
                    target.type === "auto"
                      ? "text-ink-secondary hover:bg-rail hover:text-ink"
                      : "bg-primary/10 text-lavender hover:bg-primary/20",
                  )}
                >
                  {target.type === "workflow" ? (
                    <GitBranch className="size-3.5" strokeWidth={1.9} />
                  ) : target.type === "capability" ? (
                    <Layers className="size-3.5" strokeWidth={1.9} />
                  ) : (
                    <Sparkles className="size-3.5 text-primary" strokeWidth={1.9} />
                  )}
                  <span className="max-w-[130px] truncate">{getTargetLabel(target)}</span>
                  <ChevronDown
                    className={cn(
                      "size-3 opacity-60 transition-transform duration-150",
                      pickerOpen && "rotate-180",
                    )}
                  />
                </button>

                {target.type !== "auto" && (
                  <button
                    type="button"
                    onClick={() => {
                      setTarget({ type: "auto" });
                      setPickerOpen(false);
                    }}
                    aria-label="重置为智能路由"
                    className="flex h-[26px] w-5 shrink-0 cursor-pointer items-center justify-center rounded-r-[5px] border-l border-line text-ink-muted transition-colors hover:bg-rail hover:text-ink"
                  >
                    <X className="size-3" />
                  </button>
                )}

                <CapabilityPicker
                  open={pickerOpen}
                  onClose={() => setPickerOpen(false)}
                  alignUp={compact}
                />
              </div>

              {/* Auto-Workflow multi-step toggle (only in 智能路由 auto mode) */}
              {target.type === "auto" && (
                <div className="inline-flex h-7 shrink-0 items-center overflow-hidden rounded-md border border-line-strong bg-white/[0.025]">
                  <button
                    type="button"
                    onClick={() => setAutoWorkflowEnabled(!autoWorkflow.enabled)}
                    aria-pressed={autoWorkflow.enabled}
                    title={
                      autoWorkflow.enabled
                        ? "已开启：智能路由检测到多步需求时自动生成工作流 DAG（点击关闭）"
                        : "已关闭：智能路由始终单步直接调用（点击开启多步自动造流）"
                    }
                    className={cn(
                      "inline-flex h-full cursor-pointer items-center gap-1 px-2 text-[11px] font-medium transition-colors",
                      autoWorkflow.enabled
                        ? "bg-primary/15 text-lavender hover:bg-primary/25"
                        : "text-ink-muted hover:bg-rail hover:text-ink-secondary",
                    )}
                  >
                    <GitBranch className="size-3 shrink-0" strokeWidth={1.9} />
                    <span>多步造流</span>
                  </button>
                  {autoWorkflow.enabled && (
                    <button
                      type="button"
                      onClick={() =>
                        setAutoWorkflowMode(
                          autoWorkflow.executionMode === "confirm" ? "auto" : "confirm",
                        )
                      }
                      title={
                        autoWorkflow.executionMode === "confirm"
                          ? "当前：规划完先预览确认（0 扣费，可对话微调后再跑）；点击切为自动执行"
                          : "当前：规划完立即自动执行；点击切为确认后执行"
                      }
                      className="inline-flex h-full cursor-pointer items-center border-l border-line px-1.5 font-mono text-[10.5px] text-ink-secondary transition-colors hover:bg-white/[0.06] hover:text-ink"
                    >
                      {autoWorkflow.executionMode === "confirm" ? "确认执行" : "自动执行"}
                    </button>
                  )}
                </div>
              )}

              {/* Workflow Option Chips (always inline in bottom bar for all workflows) */}
              {!compact && activeWf && <WorkflowOptionChips workflow={activeWf} />}

              {/* Single-capability quick params */}
              {activeCap && activeCap.quickParams.length > 0 && (
                <div className="flex min-w-0 max-w-full flex-wrap rounded-md bg-white/[0.035]">
                  {activeCap.quickParams.map((qp) => {
                    const cur = quickParams[qp.key] ?? qp.defaultValue;
                    const cycle = () => {
                      const idx = qp.options.indexOf(cur);
                      const next = qp.options[(idx + 1) % qp.options.length] ?? qp.defaultValue;
                      setQuickParam(qp.key, next);
                    };
                    return (
                      <button
                        key={`${activeCap.id}-${qp.key}`}
                        type="button"
                        onClick={cycle}
                        title={`点击切换${qp.label}`}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm border-r border-line px-1.5 text-[11px] text-ink-secondary transition-colors last:border-r-0 hover:bg-white/[0.07] hover:text-ink"
                      >
                        <span className="text-ink-muted">{qp.label}</span>
                        <span className="font-mono font-medium text-ink">{cur}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleSubmit}
              aria-label={compact ? "新建任务" : submitLabel}
              title={submitLabel}
              className={cn(
                "flex shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors duration-150 disabled:cursor-default",
                compact ? "size-7" : "h-7 min-w-7 gap-1 px-2.5",
                canSubmit
                  ? "bg-primary text-white hover:bg-primary-strong active:bg-primary-deep"
                  : missingSlots.length > 0
                    ? "bg-warn/15 text-warn ring-1 ring-warn/35"
                    : "bg-white/[0.06] text-ink-muted",
              )}
            >
              {!compact && (
                <span className="hidden text-[11px] font-semibold min-[420px]:inline">
                  {submitLabel}
                </span>
              )}
              <ArrowUp className="size-3.5" strokeWidth={2.4} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
