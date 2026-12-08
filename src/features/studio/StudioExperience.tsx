import { AmbientBackground } from "@/components/fx/Ambient";
import { Segmented } from "@/components/ui/segmented";
import { MivoAssetPickerSheet } from "@/features/assets/MivoAssetPickerSheet";
import { HeaderBar } from "@/features/composer/HeaderBar";
import { PromptComposer } from "@/features/composer/PromptComposer";
import { KeysSheet } from "@/features/keys/KeysSheet";
import { LogSheet } from "@/features/logs/LogSheet";
import { GenerationTheater } from "@/features/theater/GenerationTheater";
import { MANUS_EASE, cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studio-store";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import { HeroStage } from "./HeroStage";
import { TaskListPane } from "./TaskListPane";

export function StudioExperience() {
  const { phase, tasks, mobilePane, setMobilePane, setKeysOpen } = useStudioStore();
  const isTheater = phase === "theater";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        setKeysOpen(!useStudioStore.getState().keysOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setKeysOpen]);

  return (
    <div className="relative flex h-dvh w-screen flex-col overflow-hidden bg-canvas text-ink">
      <AmbientBackground dimmed={isTheater} />

      <HeaderBar />

      {isTheater && (
        <div className="relative z-10 px-3 py-2 lg:hidden">
          <Segmented
            layoutId="mobile-theater-pane"
            value={mobilePane}
            onChange={setMobilePane}
            className="w-full"
            options={[
              { value: "tasks", label: "任务", count: tasks.length },
              { value: "theater", label: "详情" },
            ]}
          />
        </div>
      )}

      <main className="relative z-10 flex min-h-0 flex-1 overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          {!isTheater ? (
            <motion.div
              key="hero"
              className="flex min-h-0 min-w-0 flex-1"
              exit={{ opacity: 0 }}
              transition={{ duration: 0.28, ease: MANUS_EASE }}
            >
              <HeroStage />
            </motion.div>
          ) : (
            <motion.div
              key="theater"
              className="flex h-full w-full min-w-0 flex-1 gap-0 overflow-hidden lg:gap-3 lg:p-3 lg:pt-3"
            >
              <motion.aside
                initial={{ opacity: 0, x: -40 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ type: "spring", stiffness: 200, damping: 26 }}
                className={cn(
                  "relative z-20 flex h-full w-full flex-col lg:w-[35%] lg:max-w-[430px] lg:min-w-[330px]",
                  mobilePane !== "tasks" && "hidden lg:flex",
                )}
              >
                <TaskListPane />
                <div className="relative z-30 shrink-0 p-3 pt-1">
                  <PromptComposer compact />
                </div>
              </motion.aside>

              <motion.div
                initial={{ opacity: 0, x: 60, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 180, damping: 24, delay: 0.06 }}
                className={cn(
                  "relative z-10 flex h-full min-w-0 flex-1 overflow-hidden lg:rounded-[26px] lg:ring-1 lg:ring-white/10 lg:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.45)]",
                  mobilePane !== "theater" && "hidden lg:flex",
                )}
              >
                <GenerationTheater />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <KeysSheet />
      <LogSheet />
      <MivoAssetPickerSheet />
    </div>
  );
}
