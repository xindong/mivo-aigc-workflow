import { cn } from "@/lib/utils";

/**
 * Static ambient aurora + dot grid (radial gradients only: no animation, no blur,
 * no cursor-tracking) so several windows can stay open cheaply.
 */
export function AmbientBackground({ dimmed = false }: { dimmed?: boolean }) {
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
      <span className={cn("living-orb absolute inset-0", busy && "living-orb-fast")} />
      <span
        className="absolute rounded-full bg-white/85"
        style={{ width: size * 0.28, height: size * 0.28, top: size * 0.2, left: size * 0.24 }}
      />
    </span>
  );
}
