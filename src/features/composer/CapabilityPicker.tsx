import { Segmented } from "@/components/ui/segmented";
import { KIND_META } from "@/lib/kind-meta";
import { CAPABILITY_PRESETS, WORKFLOW_PRESETS } from "@/lib/mock-catalog";
import { isLlmConfigured, isMivoConfigured } from "@/lib/settings-storage";
import type { MediaKind, TargetSelection } from "@/lib/studio-types";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studio-store";
import { Check, GitBranch, Search, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";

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
  /** 限定只显示某一类型（首页模式条选中后）：不显示智能路由、标签页和筛选条。 */
  scope?: "image" | "video" | "model3d" | "tool" | "flow";
}

const listVariants = {
  show: { transition: { staggerChildren: 0.012 } },
};
const itemVariants = {
  hidden: { opacity: 0, x: -6 },
  show: { opacity: 1, x: 0 },
};

export function CapabilityPicker({ open, onClose, scope }: CapabilityPickerProps) {
  const { target, setTarget, demoMode, mivoConfig, llmConfig } = useStudioStore();
  const [tabState, setTab] = useState<"workflows" | "capabilities">(
    target.type === "capability" ? "capabilities" : "workflows",
  );
  const tab = scope ? (scope === "flow" ? "workflows" : "capabilities") : tabState;
  const ref = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string>("全部");
  // 工作流有几百个：分页渲染，避免一次挂载几百行造成卡顿
  const PAGE = 40;
  const [limit, setLimit] = useState(PAGE);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 筛选条件变化时回到第一页
  useEffect(() => setLimit(PAGE), [query, group, tab]);

  const groups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const wf of WORKFLOW_PRESETS) {
      const g = wf.group ?? "综合";
      counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    return ["全部", ...counts.keys()].map((g) => ({
      name: g,
      count: g === "全部" ? WORKFLOW_PRESETS.length : (counts.get(g) ?? 0),
    }));
  }, []);

  const [capKind, setCapKind] = useState<string>("全部");
  const capKinds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const cap of CAPABILITY_PRESETS) {
      const label = KIND_META[cap.mediaKind].label;
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return ["全部", ...counts.keys()].map((name) => ({
      name,
      count: name === "全部" ? CAPABILITY_PRESETS.length : (counts.get(name) ?? 0),
    }));
  }, []);
  const filteredCapabilities = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CAPABILITY_PRESETS.filter((cap) => {
      if (scope && scope !== "flow" && cap.mediaKind !== scope) return false;
      if (!scope && capKind !== "全部" && KIND_META[cap.mediaKind].label !== capKind) return false;
      if (!q) return true;
      return `${cap.name} ${cap.id} ${cap.summary}`.toLowerCase().includes(q);
    });
  }, [query, capKind, scope]);

  const filteredWorkflows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return WORKFLOW_PRESETS.filter((wf) => {
      if (group !== "全部" && (wf.group ?? "综合") !== group) return false;
      if (!q) return true;
      return `${wf.name} ${wf.summary ?? ""} ${wf.tag}`.toLowerCase().includes(q);
    });
  }, [query, group]);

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

  const liveReady = demoMode || (isMivoConfigured(mivoConfig) && isLlmConfigured(llmConfig));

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
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 4 }}
          transition={{ duration: 0.15 }}
          className={cn(
            "absolute right-2.5 left-2.5 z-40 overflow-hidden rounded-[12px] sm:right-auto sm:left-0 sm:w-[356px] border border-line bg-surface/96 p-1.5 shadow-[0_30px_70px_-24px_rgba(0,0,0,0.45)]",
            "bottom-[calc(100%+6px)]",
          )}
        >
          {!scope && (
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
                  <div className="text-[13px] font-semibold text-ink">Mivo 智能路由</div>
                  <div className="text-[11px] text-ink-muted">
                    由自定义 LLM 自动挑选最合适的 Mivo 能力
                  </div>
                </div>
              </div>
              {target.type === "auto" && (
                <Check className="size-4 text-primary" strokeWidth={2.4} />
              )}
            </button>
          )}

          {!scope && (
            <div className="px-1 pb-1.5">
              <Segmented
                layoutId="picker-mode-tab"
                value={tab}
                onChange={setTab}
                className="w-full"
                options={[
                  { value: "workflows", label: "创作工作流", count: WORKFLOW_PRESETS.length },
                  { value: "capabilities", label: "Mivo 能力", count: CAPABILITY_PRESETS.length },
                ]}
              />
            </div>
          )}

          {(!scope || scope === "flow") && (
            <div className="flex flex-col gap-1.5 px-1 pb-1.5">
              <label className="flex h-8 items-center gap-2 rounded-[10px] border border-line-strong bg-white/[0.03] px-2.5 focus-within:border-primary/70">
                <Search className="size-3.5 shrink-0 text-ink-muted" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    tab === "workflows"
                      ? `搜索 ${WORKFLOW_PRESETS.length} 个工作流…`
                      : `搜索 ${CAPABILITY_PRESETS.length} 项 Mivo 能力…`
                  }
                  aria-label="搜索"
                  className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink placeholder:text-ink-muted focus:outline-none"
                />
              </label>
              <div className="thin-scroll flex gap-1 overflow-x-auto pb-0.5">
                {(tab === "workflows" ? groups : capKinds).map((g) => {
                  const active = (tab === "workflows" ? group : capKind) === g.name;
                  return (
                    <button
                      key={g.name}
                      type="button"
                      onClick={() => (tab === "workflows" ? setGroup(g.name) : setCapKind(g.name))}
                      className={cn(
                        "inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-colors",
                        active
                          ? "bg-primary text-white"
                          : "bg-white/[0.05] text-ink-secondary hover:bg-white/10 hover:text-ink",
                      )}
                    >
                      {g.name}
                      <span className="font-mono text-[9.5px] opacity-70">{g.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <motion.div
            key={tab}
            variants={listVariants}
            initial="hidden"
            animate="show"
            className="thin-scroll max-h-[min(320px,44dvh)] overflow-y-auto"
          >
            {tab === "workflows"
              ? filteredWorkflows.slice(0, limit).map((wf) => {
                  const selected = target.type === "workflow" && target.id === wf.id;
                  const stepCount = wf.nodes.filter(
                    (n) => n.kind !== "start" && n.kind !== "end",
                  ).length;
                  return (
                    <motion.button
                      key={wf.id}
                      variants={itemVariants}
                      type="button"
                      onClick={() => choose({ type: "workflow", id: wf.id })}
                      className={rowClass(selected)}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-[10px] bg-primary-deep text-lavender">
                          <GitBranch className="size-3.5" strokeWidth={2} />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium text-ink">{wf.name}</div>
                          <div className="truncate font-mono text-[10px] text-ink-muted">
                            {[
                              wf.sourcePlatform,
                              `${stepCount} 节点`,
                              wf.inputSlots?.length ? `${wf.inputSlots.length} 素材槽` : "",
                              wf.promptMode === "none" ? "免写词" : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="rounded-full bg-rail px-2 py-0.5 font-mono text-[9.5px] text-ink-secondary">
                          {wf.tag}
                        </span>
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            liveReady ? "bg-mint" : "bg-line-strong",
                          )}
                        />
                        {selected && <Check className="size-4 text-primary" strokeWidth={2.4} />}
                      </div>
                    </motion.button>
                  );
                })
              : filteredCapabilities.map((cap) => {
                  const selected = target.type === "capability" && target.id === cap.id;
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
                            {cap.id}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            liveReady ? "bg-mint" : "bg-line-strong",
                          )}
                        />
                        {selected && <Check className="size-4 text-primary" strokeWidth={2.4} />}
                      </div>
                    </motion.button>
                  );
                })}
          </motion.div>
          {tab === "workflows" && filteredWorkflows.length > limit && (
            <button
              type="button"
              onClick={() => setLimit((n) => n + PAGE)}
              className="mt-1 h-7 w-full cursor-pointer rounded-md text-[11.5px] text-ink-secondary transition-colors hover:bg-white/[0.05] hover:text-ink"
            >
              还有 {filteredWorkflows.length - limit} 个，点击显示更多，或输入关键词搜索
            </button>
          )}
          {((tab === "workflows" && filteredWorkflows.length === 0) ||
            (tab === "capabilities" && filteredCapabilities.length === 0)) && (
            <div className="px-3 py-6 text-center text-[12px] text-ink-muted">没有匹配的项目</div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
