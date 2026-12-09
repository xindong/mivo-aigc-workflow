import { cn } from "@/lib/utils";
import type { CSSProperties } from "react";

/**
 * 滑块：原生 range（键盘/触屏/无障碍全支持），轨道已填充部分用 CSS 变量着色。
 * `unset` 表示「未设置（使用默认）」：滑块停在起点并以淡色显示。
 */
export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
  unset = false,
  className,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (next: number) => void;
  label: string;
  unset?: boolean;
  className?: string;
}) {
  const span = Math.max(max - min, Number.EPSILON);
  const pct = Math.min(100, Math.max(0, ((value - min) / span) * 100));
  return (
    <input
      type="range"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      data-unset={unset ? "" : undefined}
      style={{ "--pct": `${unset ? 0 : pct}%` } as CSSProperties}
      className={cn("ui-range w-full cursor-pointer", className)}
    />
  );
}
