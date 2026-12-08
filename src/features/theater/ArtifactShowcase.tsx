import { GenerativeArt } from "@/components/fx/GenerativeArt";
import { MediaOverlay } from "@/components/fx/MediaOverlay";
import { selectActiveTask, useStudioStore } from "@/store/studio-store";
import { AudioLines, Box, Film, Image as ImageIcon, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";

const KIND_ICON = { image: ImageIcon, video: Film, audio: AudioLines, model3d: Box } as const;

export function ArtifactShowcase() {
  const activeTask = useStudioStore(selectActiveTask);
  const { lightboxId, setLightboxId } = useStudioStore();
  const outputs = activeTask?.outputs ?? [];
  const active = outputs.find((o) => o.id === lightboxId) ?? null;

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, setLightboxId]);

  if (outputs.length === 0) return <div className="h-8" />;

  return (
    <>
      <div className="px-4 pt-4 pb-10 sm:px-6">
        <div className="mx-auto max-w-[920px]">
          <div className="mb-3 flex items-baseline justify-between">
            <span className="font-serif text-[24px] text-white">作品集</span>
            <span className="font-mono text-[11px] text-white/40">{outputs.length} PIECES</span>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <AnimatePresence initial={false}>
              {outputs.map((art, i) => {
                const Icon = KIND_ICON[art.kind];
                return (
                  <motion.button
                    key={art.id}
                    layout
                    layoutId={`art-${art.id}`}
                    type="button"
                    initial={{
                      opacity: 0,
                      scale: 0.6,
                      rotate: i % 2 ? 6 : -6,
                      filter: "blur(12px)",
                    }}
                    animate={{ opacity: 1, scale: 1, rotate: 0, filter: "blur(0px)" }}
                    whileHover={{ y: -6, rotate: i % 2 ? 1.2 : -1.2 }}
                    transition={{ type: "spring", stiffness: 260, damping: 20 }}
                    onClick={() => setLightboxId(art.id)}
                    className="group relative aspect-[4/5] overflow-hidden rounded-[20px] text-left ring-1 ring-white/10 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.9)] cursor-zoom-in"
                  >
                    <GenerativeArt
                      seed={art.id}
                      palette={art.palette}
                      accent={art.accent}
                      className="absolute inset-0"
                    />
                    <MediaOverlay kind={art.kind} />
                    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/35 px-2 py-0.5 font-mono text-[10px] text-white ring-1 ring-white/15 backdrop-blur-md">
                      <Icon className="size-3" />
                      {art.ratio}
                    </span>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 pt-10">
                      <div className="truncate text-[13px] font-semibold text-white">
                        {art.title}
                      </div>
                      <div className="truncate font-mono text-[10px] text-white/55">
                        {art.createdAt}
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {active && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={() => setLightboxId(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xl sm:p-10"
          >
            <motion.div
              initial={{ scale: 0.85, y: 30, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.9, y: 20, opacity: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 24 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[1100px]"
            >
              <div className="relative aspect-video w-full overflow-hidden rounded-[28px] ring-1 ring-white/15 shadow-[0_60px_120px_-30px_rgba(0,0,0,1)]">
                <GenerativeArt seed={active.id} palette={active.palette} accent={active.accent} />
                <MediaOverlay kind={active.kind} large />
                <div className="grain-light pointer-events-none absolute inset-0 opacity-30" />
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 px-1">
                <div className="min-w-0">
                  <div className="font-serif text-[28px] leading-tight text-white">
                    {active.title}
                  </div>
                  <div className="truncate font-mono text-[11px] text-white/50">
                    {active.meta} · {active.createdAt}
                  </div>
                </div>
                <motion.button
                  type="button"
                  whileHover={{ rotate: 90 }}
                  onClick={() => setLightboxId(null)}
                  aria-label="关闭"
                  className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-canvas cursor-pointer"
                >
                  <X className="size-5" strokeWidth={2} />
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
