import { cn } from "@/lib/utils";

/** 纯展示的开关轨道（用于已被外层按钮包裹的场景，避免 button 嵌套）。 */
export function SwitchTrack({ checked, className }: { checked: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex h-[16px] w-[28px] shrink-0 items-center rounded-full border transition-colors duration-150",
        checked ? "border-primary bg-primary" : "border-line-strong bg-white/[0.08]",
        className,
      )}
    >
      <span
        className={cn(
          "block size-[10px] rounded-full bg-white shadow-sm transition-transform duration-150",
          checked ? "translate-x-[14px]" : "translate-x-[2px]",
        )}
      />
    </span>
  );
}

/** 开关：role=switch，键盘可用（Space/Enter）。无缩放动效，仅滑块位移 + 颜色过渡。 */
export function Switch({
  checked,
  onChange,
  disabled,
  label,
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  /** 无障碍名称 */
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-[20px] w-[36px] shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45",
        checked ? "border-primary bg-primary" : "border-line-strong bg-white/[0.08]",
        className,
      )}
    >
      <span
        className={cn(
          "pointer-events-none block size-[14px] rounded-full bg-white shadow-sm transition-transform duration-150",
          checked ? "translate-x-[18px]" : "translate-x-[2px]",
        )}
      />
    </button>
  );
}
