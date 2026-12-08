import { Sheet } from "@/components/ui/sheet";
import {
  type StudioLogEntry,
  type StudioLogLevel,
  type StudioLogScope,
  clearStudioLogs,
  formatStudioLogsForCopy,
  getStudioLogsSnapshot,
  subscribeStudioLogs,
} from "@/lib/studio-logger";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studio-store";
import { Check, ChevronDown, Copy, Search, Trash2 } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";

const LEVEL_FILTERS: Array<{ value: "all" | StudioLogLevel; label: string }> = [
  { value: "all", label: "全部" },
  { value: "error", label: "错误" },
  { value: "warn", label: "警告" },
  { value: "info", label: "信息" },
];

const SCOPE_FILTERS: Array<{ value: "all" | StudioLogScope; label: string }> = [
  { value: "all", label: "全模块" },
  { value: "llm", label: "LLM" },
  { value: "router", label: "Router" },
  { value: "workflow", label: "Workflow" },
  { value: "mivo", label: "Mivo" },
  { value: "auth", label: "Auth" },
  { value: "http", label: "HTTP" },
  { value: "ui", label: "UI" },
];

function levelStyle(level: StudioLogLevel): { badge: string; dot: string } {
  switch (level) {
    case "error":
      return { badge: "bg-danger/15 text-danger border-danger/30", dot: "bg-danger" };
    case "warn":
      return { badge: "bg-warn/15 text-warn border-warn/30", dot: "bg-warn" };
    case "debug":
      return { badge: "bg-white/5 text-ink-muted border-line", dot: "bg-ink-muted" };
    default:
      return { badge: "bg-primary/12 text-lavender border-primary/25", dot: "bg-mint" };
  }
}

function LogRow({ entry }: { entry: StudioLogEntry }) {
  const [expanded, setExpanded] = useState(entry.level === "error" && Boolean(entry.meta));
  const style = levelStyle(entry.level);
  const time = entry.ts.slice(11, 23);
  const hasMeta = Boolean(entry.meta && Object.keys(entry.meta).length > 0);

  return (
    <div
      className={cn(
        "rounded-[10px] border px-2.5 py-2 transition-colors",
        entry.level === "error"
          ? "border-danger/30 bg-danger/[0.06]"
          : entry.level === "warn"
            ? "border-warn/25 bg-warn/[0.04]"
            : "border-line/70 bg-surface-2/60",
      )}
    >
      <button
        type="button"
        disabled={!hasMeta}
        onClick={() => hasMeta && setExpanded((v) => !v)}
        className={cn(
          "flex w-full items-start gap-2 text-left",
          hasMeta ? "cursor-pointer" : "cursor-default",
        )}
      >
        <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", style.dot)} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
            <span className="text-ink-muted">{time}</span>
            <span
              className={cn(
                "rounded border px-1 py-px text-[9px] uppercase leading-tight",
                style.badge,
              )}
            >
              {entry.scope}
            </span>
            {entry.durationMs !== undefined && (
              <span className="text-ink-muted">{entry.durationMs}ms</span>
            )}
          </div>
          <div className="mt-1 break-all font-mono text-[11.5px] leading-snug text-ink">
            {entry.message}
          </div>
        </div>
        {hasMeta && (
          <ChevronDown
            className={cn(
              "mt-0.5 size-3.5 shrink-0 text-ink-muted transition-transform duration-150",
              expanded && "rotate-180",
            )}
          />
        )}
      </button>

      {hasMeta && expanded && (
        <pre className="mt-2 overflow-x-auto rounded-lg border border-line/60 bg-canvas/80 p-2 font-mono text-[10.5px] leading-relaxed text-ink-secondary">
          {JSON.stringify(entry.meta, null, 2)}
        </pre>
      )}
    </div>
  );
}

export function LogSheet() {
  const { logsOpen, setLogsOpen } = useStudioStore();
  const logs = useSyncExternalStore(subscribeStudioLogs, getStudioLogsSnapshot);

  const [levelFilter, setLevelFilter] = useState<"all" | StudioLogLevel>("all");
  const [scopeFilter, setScopeFilter] = useState<"all" | StudioLogScope>("all");
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);

  const errorCount = useMemo(() => logs.filter((l) => l.level === "error").length, [logs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = logs.filter((entry) => {
      if (levelFilter !== "all" && entry.level !== levelFilter) return false;
      if (scopeFilter !== "all" && entry.scope !== scopeFilter) return false;
      if (!q) return true;
      const hay =
        `${entry.scope} ${entry.message} ${entry.meta ? JSON.stringify(entry.meta) : ""}`.toLowerCase();
      return hay.includes(q);
    });
    return [...list].reverse();
  }, [logs, levelFilter, scopeFilter, query]);

  const handleCopy = async () => {
    const text = formatStudioLogsForCopy([...filtered].reverse());
    try {
      await navigator.clipboard.writeText(text || "(暂无日志)");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard error
    }
  };

  return (
    <Sheet
      open={logsOpen}
      onClose={() => setLogsOpen(false)}
      title="运行日志"
      maxWidthClass="max-w-[560px]"
      trailing={
        <div className="flex items-center gap-1.5 font-mono text-[11px]">
          {errorCount > 0 && (
            <span className="rounded-md bg-danger/15 px-1.5 py-0.5 text-danger">
              {errorCount} ERR
            </span>
          )}
          <span className="text-ink-muted">{logs.length} 条</span>
        </div>
      }
    >
      <div className="flex flex-col gap-2.5 p-4 pt-1">
        {/* Level filter + actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {LEVEL_FILTERS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setLevelFilter(opt.value)}
                className={cn(
                  "h-7 cursor-pointer rounded-lg border px-2.5 text-[11px] font-medium transition-colors",
                  levelFilter === opt.value
                    ? "border-primary/45 bg-primary/15 text-lavender"
                    : "border-line bg-surface-2 text-ink-secondary hover:text-ink",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={filtered.length === 0}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-line-strong bg-rail px-2.5 text-[11px] font-medium text-ink-secondary transition-colors hover:text-ink disabled:opacity-45"
            >
              {copied ? <Check className="size-3 text-mint" /> : <Copy className="size-3" />}
              <span>{copied ? "已复制" : "复制"}</span>
            </button>
            <button
              type="button"
              onClick={clearStudioLogs}
              disabled={logs.length === 0}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-line-strong bg-rail px-2.5 text-[11px] font-medium text-ink-secondary transition-colors hover:border-danger/40 hover:bg-danger/10 hover:text-danger disabled:opacity-45"
            >
              <Trash2 className="size-3" />
              <span>清空</span>
            </button>
          </div>
        </div>

        {/* Scope pills + search */}
        <div className="flex flex-wrap items-center gap-1">
          {SCOPE_FILTERS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setScopeFilter(opt.value)}
              className={cn(
                "h-6 cursor-pointer rounded-md px-2 font-mono text-[10px] transition-colors",
                scopeFilter === opt.value
                  ? "bg-white/12 text-ink"
                  : "text-ink-muted hover:bg-white/[0.05] hover:text-ink-secondary",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="筛选 URL、状态码、模型名或错误信息…"
            className="h-8 w-full rounded-lg border border-line bg-surface-2 pr-3 pl-8 font-mono text-[11.5px] text-ink placeholder:text-ink-muted focus:border-primary/60 focus:outline-none"
          />
        </div>

        {/* Dev file sink hint */}
        {import.meta.env.DEV && (
          <div className="rounded-lg border border-line/60 bg-surface-2/40 px-2.5 py-1.5 font-mono text-[10.5px] text-ink-muted">
            开发态已同步落盘至 <span className="text-ink-secondary">.logs/studio-dev.log</span>
            （自动脱敏 Key / Token）
          </div>
        )}

        {/* Log entries */}
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[14px] border border-dashed border-line py-12 text-center">
            <div className="text-[12.5px] text-ink-secondary">暂无匹配的运行日志</div>
            <div className="mt-1 text-[11px] text-ink-muted">
              发起测试连接、路由或工作流执行后将自动记录请求耗时与响应明细
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {filtered.map((entry) => (
              <LogRow key={entry.id} entry={entry} />
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}
