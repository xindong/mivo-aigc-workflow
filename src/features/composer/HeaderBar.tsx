import { LivingOrb } from "@/components/fx/Ambient";
import { MANUS_SPRING, cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studio-store";
import { KeyRound, Plus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

export function HeaderBar() {
  const { phase, demoMode, providers, tasks, setDemoMode, setKeysOpen, resetToHome } =
    useStudioStore();
  const configured = providers.filter((p) => p.apiKey.trim().length > 0).length;
  const busy = tasks.some((t) => t.liveStatus === "planning" || t.liveStatus === "running");
  const isTheater = phase === "theater";

  return (
    <header
      className={cn(
        "relative z-20 flex h-14 w-full shrink-0 items-center justify-between px-4 transition-colors duration-500 select-none sm:px-6",
        isTheater && "border-b border-line bg-canvas/70 backdrop-blur-xl",
      )}
    >
      <motion.button
        type="button"
        onClick={resetToHome}
        whileHover="hover"
        className="group flex items-center gap-2.5 cursor-pointer"
        title="回到首页"
      >
        <motion.span
          className="flex"
          variants={{ hover: { rotate: 180 } }}
          transition={{ type: "spring", stiffness: 260, damping: 14 }}
        >
          <LivingOrb size={22} busy={busy} />
        </motion.span>
        <span className="flex items-baseline gap-1 text-ink">
          <span className="text-[15px] font-bold tracking-[-0.03em]">AIGC</span>
          <span className="font-serif text-[19px] italic leading-none tracking-[-0.01em]">
            Studio
          </span>
        </span>
      </motion.button>

      <div className="flex items-center gap-1.5 sm:gap-2">
        <AnimatePresence>
          {isTheater && (
            <motion.button
              type="button"
              initial={{ opacity: 0, x: 10, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 10, scale: 0.9 }}
              whileHover={{ y: -1 }}
              transition={MANUS_SPRING}
              onClick={resetToHome}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink px-3 text-[12.5px] font-medium text-canvas shadow-[0_6px_18px_-6px_rgba(0,0,0,0.5)] cursor-pointer"
            >
              <Plus className="size-3.5" strokeWidth={2.2} />
              <span>新创作</span>
            </motion.button>
          )}
        </AnimatePresence>

        <motion.button
          type="button"
          onClick={() => setDemoMode(!demoMode)}
          title={demoMode ? "沙箱预演：不消耗额度" : "直连：使用你的 Key 真实调用"}
          className={cn(
            "relative inline-flex h-8 items-center gap-1.5 overflow-hidden rounded-full border px-3 text-[12px] font-medium backdrop-blur-md transition-colors cursor-pointer",
            demoMode
              ? "border-mint/30 bg-mint/10 text-mint"
              : "border-line-strong bg-surface/70 text-ink-secondary hover:text-ink",
          )}
        >
          <span className="relative flex size-2">
            {demoMode && <span className="orb-ring absolute inset-0 rounded-full bg-mint/60" />}
            <span
              className={cn("relative size-2 rounded-full", demoMode ? "bg-mint" : "bg-ink-muted")}
            />
          </span>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={demoMode ? "demo" : "live"}
              initial={{ y: 8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -8, opacity: 0 }}
              transition={{ duration: 0.18 }}
            >
              {demoMode ? "沙箱" : "直连"}
            </motion.span>
          </AnimatePresence>
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ y: -1 }}
          transition={MANUS_SPRING}
          onClick={() => setKeysOpen(true)}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong bg-surface/70 px-3 text-[12px] font-medium text-ink backdrop-blur-md transition-colors hover:bg-surface cursor-pointer"
        >
          <KeyRound className="size-3.5" strokeWidth={1.8} />
          <span className="hidden sm:inline">Keys</span>
          <span className="font-mono text-[10.5px] text-ink-muted">
            {configured}/{providers.length}
          </span>
        </motion.button>
      </div>
    </header>
  );
}
