import { cn } from "@/lib/utils";
import { motion, useMotionValue, useSpring } from "motion/react";
import { useEffect } from "react";

/**
 * Pure-GPU ambient aurora + dot grid + cursor light.
 * Uses translate3d on a pre-painted radial orb (zero per-frame background repaints)
 * and smooth radial-gradient halos instead of expensive blur-[80px] layers.
 */
export function AmbientBackground({ dimmed = false }: { dimmed?: boolean }) {
  const mx = useMotionValue(-999);
  const my = useMotionValue(-999);
  const sx = useSpring(mx, { stiffness: 75, damping: 24, mass: 0.5 });
  const sy = useSpring(my, { stiffness: 75, damping: 24, mass: 0.5 });

  useEffect(() => {
    if (dimmed) return;
    mx.set(window.innerWidth * 0.5 - 280);
    my.set(window.innerHeight * 0.35 - 280);

    const onMove = (e: PointerEvent) => {
      mx.set(e.clientX - 280);
      my.set(e.clientY - 280);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [dimmed, mx, my]);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-0 z-0 overflow-hidden transition-opacity duration-700",
        dimmed ? "opacity-35" : "opacity-100",
      )}
    >
      <div className="aurora-a absolute -top-[22vw] -left-[10vw] size-[62vw] rounded-full" />
      <div className="aurora-b absolute -right-[14vw] -bottom-[24vw] size-[60vw] rounded-full" />
      <div className="aurora-c absolute top-[24vh] left-[32vw] size-[40vw] rounded-full" />
      <div className="dot-grid absolute inset-0" />
      {!dimmed && (
        <motion.div
          className="pointer-events-none absolute top-0 left-0 size-[560px] rounded-full will-change-transform"
          style={{
            x: sx,
            y: sy,
            background:
              "radial-gradient(circle, rgba(116,94,245,0.22) 0%, rgba(116,94,245,0.08) 38%, transparent 70%)",
          }}
        />
      )}
    </div>
  );
}

/** The brand's living, morphing spectrum blob. */
export function LivingOrb({
  size = 20,
  busy = false,
  className,
}: {
  size?: number;
  busy?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <span
        className={cn(
          "living-orb absolute inset-0 opacity-60 blur-[4px]",
          busy && "living-orb-fast",
        )}
      />
      <span className={cn("living-orb absolute inset-0", busy && "living-orb-fast")} />
      <span
        className="absolute rounded-full bg-white/85"
        style={{ width: size * 0.28, height: size * 0.28, top: size * 0.2, left: size * 0.24 }}
      />
    </span>
  );
}
