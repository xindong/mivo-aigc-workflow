import { Segmented } from "@/components/ui/segmented";
import { KIND_META } from "@/lib/kind-meta";
import { CAPABILITY_PRESETS, WORKFLOW_PRESETS } from "@/lib/mock-catalog";
import type { MediaKind, TargetSelection } from "@/lib/studio-types";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studio-store";
import { Check, GitBranch, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

function KindIcon({ kind }: { kind: MediaKind }) {
  const meta = KIND_META[kind];
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br text-white shadow-sm",
        meta.tint,
      )}
    >
      <meta.Icon className="size-3.5" strokeWidth={2} />
    </span>
  );
}

interface CapabilityPickerProps {
  open: boolean;
  onClose: () => void;
  alignUp?: boolean;
}

const listVariants = {
  show: { transition: { staggerChildren: 0.028 } },
};
const itemVariants = {
  hidden: { opacity: 0, x: -8 },
  show: { opacity: 1, x: 0 },
};

export function CapabilityPicker({ open, onClose, alignUp = false }: CapabilityPickerProps) {
  const { target, setTarget, demoMode, providers } = useStudioStore();
  const [tab, setTab] = useState<"workflows" | "capabilities">(
    target.type === "capability" ? "capabilities" : "workflows",
  );
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current?.parentElement && !ref.current.parentElement.contains(e.target as Node))
        onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const configured = new Set(providers.filter((p) => p.apiKey.trim()).map((p) => p.id));

  const choose = (next: TargetSelection) => {
    setTarget(next);
    onClose();
  };

  const rowClass = (selected: boolean) =>
    cn(
      "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer",
      selected ? "bg-primary/[0.14]" : "hover:bg-white/[0.04]",
    );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: alignUp ? 4 : -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: alignUp ? 4 : -4 }}
          transition={{ duration: 0.15 }}
          className={cn(
            "absolute right-2.5 left-2.5 z-40 overflow-hidden rounded-[12px] sm:right-auto sm:left-0 sm:w-[320px] border border-line bg-surface/96 p-1.5 shadow-[0_30px_70px_-24px_rgba(0,0,0,0.45)] backdrop-blur-md",
            alignUp
              ? "bottom-[calc(100%+6px)]"
              : "bottom-[calc(100%+6px)] sm:top-[calc(100%+6px)] sm:bottom-auto",
          )}
        >
          <button
            type="button"
            onClick={() => choose({ type: "auto" })}
            className={cn(rowClass(target.type === "auto"), "mb-1 px-2.5 py-2")}
          >
            <div className="flex items-center gap-2.5">
              <span className="living-orb flex size-7 items-center justify-center">
                <Sparkles className="size-3.5 text-white" strokeWidth={2} />
              </span>
              <div>
                <div className="text-[13px] font-semibold text-ink">智能路由</div>
                <div className="text-[11px] text-ink-muted">自动挑选最合适的模型与流程</div>
              </div>
            </div>
            {target.type === "auto" && <Check className="size-4 text-primary" strokeWidth={2.4} />}
          </button>

          <div className="px-1 pb-1.5">
            <Segmented
              layoutId="picker-mode-tab"
              value={tab}
              onChange={setTab}
              className="w-full"
              options={[
                { value: "workflows", label: "创作流", count: WORKFLOW_PRESETS.length },
                { value: "capabilities", label: "单模型", count: CAPABILITY_PRESETS.length },
              ]}
            />
          </div>

          <motion.div
            key={tab}
            variants={listVariants}
            initial="hidden"
            animate="show"
            className="thin-scroll max-h-[min(250px,36dvh)] overflow-y-auto"
          >
            {tab === "workflows"
              ? WORKFLOW_PRESETS.map((wf) => {
                  const selected = target.type === "workflow" && target.id === wf.id;
                  const ready =
                    demoMode || wf.requiredProviders.every((pid) => configured.has(pid));
                  return (
                    <motion.button
                      key={wf.id}
                      variants={itemVariants}
                      type="button"
                      onClick={() => choose({ type: "workflow", id: wf.id })}
                      className={rowClass(selected)}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex size-7 items-center justify-center rounded-[10px] bg-primary-deep text-lavender">
                          <GitBranch className="size-3.5" strokeWidth={2} />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium text-ink">{wf.name}</div>
                          <div className="truncate font-mono text-[10px] text-ink-muted">
                            {[
                              wf.inputSlots?.length ? `${wf.inputSlots.length} 素材槽` : "",
                              wf.inputOptions?.length ? `${wf.inputOptions.length} 选项` : "",
                              wf.promptMode === "none"
                                ? "免写词"
                                : wf.promptMode === "optional"
                                  ? "文本可选"
                                  : "需填词",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-rail px-2 py-0.5 font-mono text-[10px] text-ink-secondary">
                          {wf.tag}
                        </span>
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            ready ? "bg-mint" : "bg-line-strong",
                          )}
                        />
                        {selected && <Check className="size-4 text-primary" strokeWidth={2.4} />}
                      </div>
                    </motion.button>
                  );
                })
              : CAPABILITY_PRESETS.map((cap) => {
                  const selected = target.type === "capability" && target.id === cap.id;
                  const ready = demoMode || configured.has(cap.providerId);
                  return (
                    <motion.button
                      key={cap.id}
                      variants={itemVariants}
                      type="button"
                      onClick={() => choose({ type: "capability", id: cap.id })}
                      className={rowClass(selected)}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <KindIcon kind={cap.mediaKind} />
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium text-ink">
                            {cap.name}
                          </div>
                          <div className="truncate font-mono text-[10px] text-ink-muted">
                            {cap.scenarios.join(" · ")}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {!cap.corsDirect && (
                          <span className="rounded-full border border-line-strong px-1.5 py-0.5 font-mono text-[9px] leading-none text-ink-muted">
                            PROXY
                          </span>
                        )}
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            ready ? "bg-mint" : "bg-line-strong",
                          )}
                        />
                        {selected && <Check className="size-4 text-primary" strokeWidth={2.4} />}
                      </div>
                    </motion.button>
                  );
                })}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
