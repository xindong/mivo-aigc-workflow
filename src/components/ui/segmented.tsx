import { MANUS_SPRING, cn } from "@/lib/utils";
import { motion } from "motion/react";
import type { ReactNode } from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  icon?: ReactNode;
}

interface SegmentedProps<T extends string> {
  layoutId: string;
  value: T;
  options: Array<SegmentedOption<T>>;
  onChange: (value: T) => void;
  className?: string;
}

export function Segmented<T extends string>({
  layoutId,
  value,
  options,
  onChange,
  className,
}: SegmentedProps<T>) {
  return (
    <div
      className={cn(
        "inline-flex items-center rounded-full bg-ink/[0.055] p-1 select-none",
        className,
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              "relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors duration-200 cursor-pointer",
              active ? "text-ink" : "text-ink-secondary hover:text-ink",
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={MANUS_SPRING}
                className="absolute inset-0 -z-10 rounded-full bg-surface shadow-[0_2px_10px_-2px_rgba(0,0,0,0.18)]"
              />
            )}
            {opt.icon}
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span className="font-mono text-[10px] text-ink-muted">{opt.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
