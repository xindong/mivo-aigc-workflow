import { cn } from "@/lib/utils";
import { Check, Copy } from "lucide-react";
import { useState } from "react";

export type ParamValue = unknown;

export function isEmptyParam(v: ParamValue): boolean {
  return (
    v === undefined ||
    v === null ||
    v === "" ||
    (Array.isArray(v) && v.length === 0) ||
    (typeof v === "object" && v !== null && !Array.isArray(v) && Object.keys(v).length === 0)
  );
}

export function formatParam(v: ParamValue): string {
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return JSON.stringify(v, null, 2);
}

function isScalar(v: ParamValue): boolean {
  return (
    typeof v === "number" || typeof v === "boolean" || (typeof v === "string" && v.length <= 32)
  );
}

/** 取一条记录里最适合在折叠态展示的短参数（比例 / 分辨率 / 时长 / 模型 / seed 等标量）。 */
export function pickKeyParams(
  rec: Record<string, unknown> | undefined,
  max = 4,
): [string, string][] {
  if (!rec) return [];
  const out: [string, string][] = [];
  for (const [k, v] of Object.entries(rec)) {
    if (out.length >= max) break;
    if (isEmptyParam(v) || !isScalar(v)) continue;
    out.push([k, String(v)]);
  }
  return out;
}

export function CopyButton({ text, label = "复制" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          window.setTimeout(() => setDone(false), 1500);
        });
      }}
      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-white/50 hover:bg-white/10 hover:text-white/85 cursor-pointer"
    >
      {done ? <Check className="size-3" /> : <Copy className="size-3" />}
      <span>{done ? "已复制" : label}</span>
    </button>
  );
}

export function SectionTitle({
  children,
  copyText,
}: {
  children: React.ReactNode;
  copyText?: string;
}) {
  return (
    <div className="mb-1 flex items-center justify-between">
      <span className="font-mono text-[10px] tracking-[0.12em] text-white/35 uppercase">
        {children}
      </span>
      {copyText && <CopyButton text={copyText} label="复制 JSON" />}
    </div>
  );
}

/** 键值表：短值同行展示，长文本/对象折行为代码块。空值自动跳过。 */
export function ParamTable({
  rows,
  className,
}: {
  rows: Array<[string, ParamValue]>;
  className?: string;
}) {
  const shown = rows.filter(([, v]) => !isEmptyParam(v));
  if (shown.length === 0) return null;
  return (
    <div
      className={cn(
        "divide-y divide-white/[0.05] rounded-[10px] bg-black/25 ring-1 ring-white/[0.06]",
        className,
      )}
    >
      {shown.map(([k, v]) => {
        const text = formatParam(v);
        const long = text.length > 48 || text.includes("\n");
        return (
          <div
            key={k}
            className={cn(
              "gap-x-3 px-2.5 py-1.5 font-mono text-[11px] leading-relaxed",
              long ? "block" : "grid grid-cols-[minmax(80px,32%)_1fr]",
            )}
          >
            <span className="text-white/40">{k}</span>
            {long ? (
              <pre className="mt-0.5 max-h-40 overflow-auto whitespace-pre-wrap break-all text-white/80">
                {text}
              </pre>
            ) : (
              <span className="break-all text-white/80">{text}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
