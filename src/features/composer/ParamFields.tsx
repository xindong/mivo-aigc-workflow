import { AnchoredMenu } from "@/components/ui/anchored-menu";
import { Slider } from "@/components/ui/slider";
import { SwitchTrack } from "@/components/ui/switch";
import type { CapabilityParam, WorkflowPreset } from "@/lib/studio-types";
import { cn } from "@/lib/utils";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

/**
 * 统一参数区：创作流的「选项/文本」与单步能力的「协议参数」共用同一套字段，
 * 放在输入框卡片外面的上方。每个字段都是「标题在上、控件在下」，
 * 每行占满整行宽度：首页最多 6 个，窄栏最多 3 个（文本项更少）。
 */

export type TextField = {
  kind: "text";
  key: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  multiline?: boolean;
};

export type FieldDef = CapabilityParam | TextField;

const UNSET = "默认";
/** 字段很多（如 3D 能力的二十多个参数）时先显示前几项，其余就地展开。 */
const COLLAPSED_ROWS = 2;

/** 把 items 均衡切成若干行：每行最多 max 个，且每行内的元素总是占满整行宽度。 */
export function balancedRows<T>(items: T[], max = 3): T[][] {
  if (items.length === 0) return [];
  const rowCount = Math.ceil(items.length / max);
  const base = Math.floor(items.length / rowCount);
  const extra = items.length % rowCount;
  const rows: T[][] = [];
  let cursor = 0;
  for (let i = 0; i < rowCount; i += 1) {
    const size = base + (i < extra ? 1 : 0);
    rows.push(items.slice(cursor, cursor + size));
    cursor += size;
  }
  return rows;
}

/** 创作流 → 字段：文本项在前，随后是下拉/滑块选项。 */
export function fieldsFromWorkflow(wf: WorkflowPreset): FieldDef[] {
  const texts: FieldDef[] = (wf.inputTexts ?? []).map((t) => ({
    kind: "text",
    key: t.key,
    label: t.label,
    ...(t.placeholder ? { placeholder: t.placeholder } : {}),
    ...(t.required ? { required: true } : {}),
    ...(t.multiline ? { multiline: true } : {}),
  }));
  const options: FieldDef[] = (wf.inputOptions ?? []).map((o) => {
    if (o.slider) {
      const def = Number(o.defaultValue);
      return {
        kind: "slider",
        key: o.key,
        label: o.label,
        min: o.slider.min,
        max: o.slider.max,
        step: o.slider.step,
        ...(o.slider.unit ? { unit: o.slider.unit } : {}),
        ...(Number.isFinite(def) ? { defaultValue: def } : {}),
      };
    }
    return {
      kind: "select",
      key: o.key,
      label: o.label,
      options: o.options,
      defaultValue: o.defaultValue,
    };
  });
  return [...texts, ...options];
}

function decimals(step: number): number {
  const s = String(step);
  const i = s.indexOf(".");
  return i < 0 ? 0 : s.length - i - 1;
}

function fmtNumber(n: number, step: number): string {
  return decimals(step) > 0 ? n.toFixed(decimals(step)) : String(n);
}

function fmtInt(n: number): string {
  return n.toLocaleString("en-US");
}

/** 当前值：用户改过的 > 协议/模板默认值 > 未设置。 */
function currentValue(p: CapabilityParam, values: Record<string, string>): string | undefined {
  const touched = values[p.key];
  if (touched !== undefined && touched !== "") return touched;
  if (p.kind === "switch") return String(p.defaultValue);
  if (p.defaultValue !== undefined) return String(p.defaultValue);
  return undefined;
}

type OnChange = (key: string, value: string) => void;

function FieldShell({
  label,
  hint,
  required,
  right,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1" title={hint}>
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-ink-muted">
          <span className="truncate">{label}</span>
          {required && (
            <span className="shrink-0 rounded-full bg-warn/20 px-1.5 py-px font-mono text-[9px] text-warn">
              必填
            </span>
          )}
        </span>
        {right}
      </div>
      {children}
    </div>
  );
}

const BOX =
  "flex h-9 w-full items-center rounded-[10px] border bg-white/[0.03] px-3 text-[12.5px] transition-colors";

function SelectField({
  param,
  values,
  onChange,
}: {
  param: Extract<CapabilityParam, { kind: "select" }>;
  values: Record<string, string>;
  onChange: OnChange;
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const value = currentValue(param, values);

  return (
    <FieldShell label={param.label} {...(param.description ? { hint: param.description } : {})}>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={cn(
          BOX,
          "cursor-pointer justify-between gap-2",
          open
            ? "border-primary/70 bg-primary/10 text-ink"
            : "border-line-strong text-ink hover:border-white/30 hover:bg-white/[0.06]",
        )}
      >
        <span className={cn("truncate font-medium", value === undefined && "text-ink-muted")}>
          {value ?? UNSET}
        </span>
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-ink-muted transition-transform duration-200",
            open && "rotate-180 text-lavender",
          )}
        />
      </button>
      <AnchoredMenu
        anchorRef={btnRef}
        open={open}
        onClose={() => setOpen(false)}
        matchWidth
        minWidth={144}
      >
        {param.options.map((choice) => {
          const active = choice === value;
          return (
            <button
              key={choice}
              type="button"
              onClick={() => {
                onChange(param.key, choice);
                setOpen(false);
              }}
              className={cn(
                "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[12.5px] transition-colors",
                active
                  ? "bg-primary/18 font-medium text-lavender"
                  : "text-ink-secondary hover:bg-white/[0.06] hover:text-ink",
              )}
            >
              <span className="truncate">{choice}</span>
              {active && <Check className="size-3.5 shrink-0 text-primary" strokeWidth={2.5} />}
            </button>
          );
        })}
      </AnchoredMenu>
    </FieldShell>
  );
}

function SliderField({
  param,
  values,
  onChange,
}: {
  param: Extract<CapabilityParam, { kind: "slider" }>;
  values: Record<string, string>;
  onChange: OnChange;
}) {
  const cur = currentValue(param, values);
  const num = cur === undefined ? param.min : Number(cur);
  return (
    <FieldShell
      label={param.label}
      {...(param.description ? { hint: param.description } : {})}
      right={
        <span className="font-mono text-[12px] text-ink tabular-nums">
          {cur === undefined ? (
            <span className="text-ink-muted">{UNSET}</span>
          ) : (
            `${fmtNumber(Number(cur), param.step)}${param.unit ?? ""}`
          )}
        </span>
      }
    >
      <div className={cn(BOX, "border-line-strong")}>
        <Slider
          label={param.label}
          value={Number.isFinite(num) ? num : param.min}
          min={param.min}
          max={param.max}
          step={param.step}
          unset={cur === undefined}
          onChange={(v) => onChange(param.key, fmtNumber(v, param.step))}
        />
      </div>
    </FieldShell>
  );
}

function SwitchField({
  param,
  values,
  onChange,
}: {
  param: Extract<CapabilityParam, { kind: "switch" }>;
  values: Record<string, string>;
  onChange: OnChange;
}) {
  const on = currentValue(param, values) === "true";
  return (
    <FieldShell label={param.label} {...(param.description ? { hint: param.description } : {})}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={param.label}
        onClick={() => onChange(param.key, String(!on))}
        className={cn(
          BOX,
          "cursor-pointer justify-between",
          on
            ? "border-primary/50 bg-primary/10 text-lavender"
            : "border-line-strong text-ink-secondary hover:border-white/30 hover:bg-white/[0.06]",
        )}
      >
        <span className="font-medium">{on ? "开启" : "关闭"}</span>
        <SwitchTrack checked={on} />
      </button>
    </FieldShell>
  );
}

function NumberField({
  param,
  values,
  onChange,
}: {
  param: Extract<CapabilityParam, { kind: "number" }>;
  values: Record<string, string>;
  onChange: OnChange;
}) {
  return (
    <FieldShell
      label={param.label}
      {...(param.description ? { hint: param.description } : {})}
      right={
        <span className="font-mono text-[9.5px] text-ink-muted">
          {fmtInt(param.min)} – {fmtInt(param.max)}
        </span>
      }
    >
      <input
        type="number"
        inputMode="numeric"
        min={param.min}
        max={param.max}
        value={values[param.key] ?? ""}
        placeholder={param.defaultValue !== undefined ? fmtInt(param.defaultValue) : UNSET}
        aria-label={param.label}
        onChange={(e) => onChange(param.key, e.target.value)}
        onBlur={(e) => {
          const n = Number(e.target.value);
          if (e.target.value !== "" && Number.isFinite(n)) {
            onChange(param.key, String(Math.min(param.max, Math.max(param.min, Math.round(n)))));
          }
        }}
        className={cn(
          BOX,
          "border-line-strong font-mono text-ink placeholder:text-ink-muted focus:border-primary/70 focus:bg-primary/[0.06] focus:outline-none",
        )}
      />
    </FieldShell>
  );
}

function TextInputField({
  field,
  values,
  onChange,
}: {
  field: TextField;
  values: Record<string, string>;
  onChange: OnChange;
}) {
  const value = values[field.key] ?? "";
  const missing = Boolean(field.required && !value.trim());
  const ref = useRef<HTMLTextAreaElement>(null);

  // 外观与单行 input 一致；内容超出一行时自动长高（可换行），上限 120px
  // biome-ignore lint/correctness/useExhaustiveDependencies: value 变化时需要重新量高度
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(120, Math.max(36, el.scrollHeight))}px`;
  }, [value]);

  return (
    <FieldShell label={field.label} required={Boolean(field.required)}>
      <textarea
        ref={ref}
        rows={1}
        value={value}
        onChange={(e) => onChange(field.key, e.target.value)}
        placeholder={field.placeholder}
        title={field.placeholder}
        aria-label={field.label}
        className={cn(
          "thin-scroll block h-9 w-full resize-none overflow-y-auto rounded-[10px] border bg-white/[0.03] px-3 py-[7px] text-[12.5px] leading-[20px] text-ink placeholder:truncate placeholder:text-ink-muted/70 focus:outline-none",
          missing
            ? "border-warn/50 focus:border-warn/80"
            : "border-line-strong hover:border-white/30 focus:border-primary/70 focus:bg-primary/[0.06]",
        )}
      />
    </FieldShell>
  );
}

function renderField(f: FieldDef, values: Record<string, string>, onChange: OnChange) {
  switch (f.kind) {
    case "select":
      return <SelectField key={f.key} param={f} values={values} onChange={onChange} />;
    case "slider":
      return <SliderField key={f.key} param={f} values={values} onChange={onChange} />;
    case "switch":
      return <SwitchField key={f.key} param={f} values={values} onChange={onChange} />;
    case "number":
      return <NumberField key={f.key} param={f} values={values} onChange={onChange} />;
    default:
      return <TextInputField key={f.key} field={f} values={values} onChange={onChange} />;
  }
}

const gridFor = (weights: number[]) => ({
  gridTemplateColumns: weights.map((w) => `minmax(0, ${w}fr)`).join(" "),
});

/** 文本项占 2 格（要写字），其余控件占 1 格。 */
const weightOf = (f: FieldDef): number => (f.kind === "text" ? 2 : 1);

/** 按权重贪心装行：每行总权重不超过 max，且每行的字段占满整行宽度。 */
function packRows(fields: FieldDef[], max: number): FieldDef[][] {
  const rows: FieldDef[][] = [];
  let cur: FieldDef[] = [];
  let sum = 0;
  for (const f of fields) {
    const w = Math.min(weightOf(f), max);
    if (cur.length > 0 && sum + w > max) {
      rows.push(cur);
      cur = [];
      sum = 0;
    }
    cur.push(f);
    sum += w;
  }
  if (cur.length > 0) rows.push(cur);
  return rows;
}

/** 输入框外面上方的统一参数区：所有字段（含文本）在同一个网格里排成行。 */
export function ParamFields({
  fields,
  values,
  onChange,
  compact = false,
}: {
  fields: FieldDef[];
  values: Record<string, string>;
  onChange: OnChange;
  /** 窄栏（任务页左侧）每行 3 格；首页宽版每行 6 格 */
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  if (fields.length === 0) return null;

  const allRows = packRows(fields, compact ? 3 : 6);
  const collapsible = allRows.length > COLLAPSED_ROWS + 1;
  const rows = collapsible && !expanded ? allRows.slice(0, COLLAPSED_ROWS) : allRows;
  const hidden = collapsible ? allRows.slice(COLLAPSED_ROWS).reduce((n, r) => n + r.length, 0) : 0;

  return (
    <div className="mb-2.5 flex flex-col gap-2.5 px-0.5">
      {rows.map((row) => (
        <div
          key={row.map((f) => f.key).join("|")}
          className="grid items-start gap-2.5"
          style={gridFor(row.map((f) => Math.min(weightOf(f), compact ? 3 : 6)))}
        >
          {row.map((f) => renderField(f, values, onChange))}
        </div>
      ))}
      {collapsible && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="inline-flex h-7 w-full cursor-pointer items-center justify-center gap-1 rounded-[10px] border border-dashed border-line-strong text-[11.5px] text-ink-muted transition-colors hover:border-white/30 hover:text-ink"
        >
          {expanded ? (
            <>
              收起
              <ChevronUp className="size-3" />
            </>
          ) : (
            <>
              更多参数（{hidden}）
              <ChevronDown className="size-3" />
            </>
          )}
        </button>
      )}
    </div>
  );
}
