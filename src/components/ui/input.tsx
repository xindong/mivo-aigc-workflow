import { cn } from "@/lib/utils";
import type { InputHTMLAttributes } from "react";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-9 w-full rounded-[12px] border border-line bg-surface px-2.5 text-[12px] text-ink placeholder:text-ink-muted transition-colors duration-150 focus:border-ink focus:outline-none disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
