import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect } from "react";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  trailing?: ReactNode;
  maxWidthClass?: string;
  children: ReactNode;
}

export function Sheet({
  open,
  onClose,
  title,
  trailing,
  maxWidthClass = "max-w-[440px]",
  children,
}: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end p-0 sm:p-3">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-[6px]"
          />
          <motion.aside
            initial={{ x: "110%", rotate: 3, opacity: 0.6 }}
            animate={{ x: 0, rotate: 0, opacity: 1 }}
            exit={{ x: "110%", rotate: 2, opacity: 0.6 }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            style={{ transformOrigin: "bottom right" }}
            className={cn(
              "relative z-10 flex h-full w-full flex-col overflow-hidden bg-canvas shadow-[0_30px_80px_-20px_rgba(0,0,0,0.45)] ring-1 ring-line sm:rounded-[28px]",
              maxWidthClass,
            )}
          >
            <header className="flex h-16 shrink-0 items-center justify-between px-5">
              <div className="flex items-baseline gap-2">
                <h2 className="font-serif text-[26px] leading-none tracking-[-0.01em] text-ink">
                  {title}
                </h2>
                {trailing}
              </div>
              <motion.button
                type="button"
                whileHover={{ rotate: 90 }}
                onClick={onClose}
                aria-label="关闭"
                className="flex size-9 items-center justify-center rounded-full bg-rail text-ink-secondary transition-colors hover:bg-primary hover:text-white cursor-pointer"
              >
                <X className="size-4" strokeWidth={2} />
              </motion.button>
            </header>
            <div className="thin-scroll flex-1 overflow-y-auto">{children}</div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
