import { GenerativeArt } from "@/components/fx/GenerativeArt";
import { MediaOverlay } from "@/components/fx/MediaOverlay";
import { INSPIRATIONS, type Inspiration } from "@/lib/inspirations";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studio-store";
import { ArrowUpRight, Heart } from "lucide-react";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import type { PointerEvent } from "react";

const WIDTH: Record<Inspiration["ratio"], string> = {
  portrait: "w-[150px] sm:w-[168px]",
  landscape: "w-[260px] sm:w-[300px]",
  square: "w-[200px] sm:w-[224px]",
};

function InspirationCard({ item }: { item: Inspiration }) {
  const submitPrompt = useStudioStore((s) => s.submitPrompt);
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const rx = useSpring(useTransform(py, [0, 1], [9, -9]), { stiffness: 220, damping: 18 });
  const ry = useSpring(useTransform(px, [0, 1], [-11, 11]), { stiffness: 220, damping: 18 });
  const shineX = useTransform(px, [0, 1], ["0%", "100%"]);
  const shineY = useTransform(py, [0, 1], ["0%", "100%"]);
  const shine = useTransform(
    [shineX, shineY],
    ([x, y]) =>
      `radial-gradient(220px circle at ${x} ${y}, rgba(255,255,255,0.35), transparent 60%)`,
  );

  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width);
    py.set((e.clientY - r.top) / r.height);
  };
  const onLeave = () => {
    px.set(0.5);
    py.set(0.5);
  };

  return (
    <div className="shrink-0 [perspective:900px]">
      <motion.button
        type="button"
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        onClick={() => void submitPrompt({ prompt: item.prompt, target: item.target })}
        style={{ rotateX: rx, rotateY: ry }}
        whileHover={{ y: -4 }}
        transition={{ type: "spring", stiffness: 300, damping: 20 }}
        className={cn(
          "group relative block h-[210px] overflow-hidden rounded-[22px] text-left shadow-[0_18px_40px_-22px_rgba(0,0,0,0.55)] ring-1 ring-black/5 cursor-pointer sm:h-[232px]",
          WIDTH[item.ratio],
        )}
        title={`一键同款：${item.prompt}`}
      >
        <GenerativeArt
          seed={item.id}
          palette={item.palette}
          accent={item.accent}
          style={item.style}
          className="absolute inset-0"
        />
        <MediaOverlay kind={item.kind} />
        <div className="grain-light pointer-events-none absolute inset-0 opacity-40" />

        {/* Pointer shine */}
        <motion.div
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{ background: shine }}
        />

        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent p-3 pt-10">
          <div className="flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-[13.5px] font-semibold text-white">{item.title}</div>
              <div className="flex items-center gap-1.5 text-[11px] text-white/70">
                <span className="truncate">{item.author}</span>
                <Heart className="size-3 fill-current" strokeWidth={0} />
                <span>{item.likes}</span>
              </div>
            </div>
            <span className="flex size-7 shrink-0 translate-y-2 items-center justify-center rounded-full bg-white text-canvas opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
              <ArrowUpRight className="size-4" strokeWidth={2.2} />
            </span>
          </div>
        </div>

        <span className="absolute top-2.5 left-2.5 translate-y-[-6px] rounded-full bg-primary px-2 py-0.5 text-[10.5px] font-semibold text-white opacity-0 shadow transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
          一键同款
        </span>
      </motion.button>
    </div>
  );
}

export function InspirationWall() {
  const half = Math.ceil(INSPIRATIONS.length / 2);
  const rowA = INSPIRATIONS.slice(0, half);
  const rowB = INSPIRATIONS.slice(half);

  return (
    <motion.section
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, delay: 0.65, ease: [0.22, 1, 0.36, 1] }}
      className="w-full pb-10"
    >
      <div className="mx-auto mb-5 flex w-full max-w-[1100px] items-end justify-between px-5">
        <div>
          <div className="font-mono text-[10.5px] tracking-[0.2em] text-ink-muted uppercase">
            Community · Live
          </div>
          <h2 className="mt-1 font-serif text-[30px] leading-none tracking-[-0.01em] text-ink">
            灵感广场
            <span className="ml-2 font-sans text-[13px] font-normal text-ink-secondary">
              点一下，就开拍
            </span>
          </h2>
        </div>
        <span className="hidden items-center gap-1.5 rounded-full border border-line-strong bg-surface/60 px-3 py-1 text-[11.5px] text-ink-secondary backdrop-blur sm:inline-flex">
          <span className="relative flex size-1.5">
            <span className="orb-ring absolute inset-0 rounded-full bg-primary" />
            <span className="relative size-1.5 rounded-full bg-primary" />
          </span>
          正在创作 2,148 人
        </span>
      </div>

      <div className="marquee-pause edge-fade-x flex flex-col gap-4 overflow-hidden py-3">
        <div className="marquee-left flex w-max gap-4 pr-4">
          {[...rowA, ...rowA].map((item, i) => (
            <InspirationCard key={`${item.id}-a${i.toString()}`} item={item} />
          ))}
        </div>
        <div className="marquee-right flex w-max gap-4 pr-4">
          {[...rowB, ...rowB].map((item, i) => (
            <InspirationCard key={`${item.id}-b${i.toString()}`} item={item} />
          ))}
        </div>
      </div>
    </motion.section>
  );
}
