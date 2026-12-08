import { cn } from "@/lib/utils";
import { Play } from "lucide-react";

type Kind = "image" | "video" | "audio" | "model3d";

/** Kind-specific living overlay placed above a GenerativeArt surface. */
export function MediaOverlay({ kind, large = false }: { kind: Kind; large?: boolean }) {
  if (kind === "video") {
    return (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span
          className={cn(
            "flex items-center justify-center rounded-full bg-white/20 text-white ring-1 ring-white/40 backdrop-blur-md",
            large ? "size-16" : "size-10",
          )}
        >
          <Play className={cn("fill-current", large ? "size-6" : "size-4")} strokeWidth={0} />
        </span>
        <span className="absolute right-3 bottom-3 left-3 h-[3px] overflow-hidden rounded-full bg-white/20">
          <span className="block h-full w-1/3 rounded-full bg-white/80" />
        </span>
      </div>
    );
  }
  if (kind === "audio") {
    return (
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-1/2 items-end justify-center gap-[3px] px-6 pb-5">
        {Array.from({ length: large ? 42 : 22 }, (_, i) => (
          <span
            key={i.toString()}
            className="eq-bar w-[3px] rounded-full bg-white/80"
            style={{
              height: `${30 + ((i * 37) % 70)}%`,
              animationDelay: `${(i % 7) * -0.17}s`,
              animationDuration: `${0.9 + (i % 5) * 0.12}s`,
            }}
          />
        ))}
      </div>
    );
  }
  if (kind === "model3d") {
    const size = large ? 92 : 46;
    const half = size / 2;
    const faces = [
      `translateZ(${half}px)`,
      `rotateY(180deg) translateZ(${half}px)`,
      `rotateY(90deg) translateZ(${half}px)`,
      `rotateY(-90deg) translateZ(${half}px)`,
      `rotateX(90deg) translateZ(${half}px)`,
      `rotateX(-90deg) translateZ(${half}px)`,
    ];
    return (
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
        style={{ perspective: 600 }}
      >
        <div className="cube-spin relative" style={{ width: size, height: size }}>
          {faces.map((t) => (
            <span
              key={t}
              className="absolute inset-0 border border-white/70 bg-white/10"
              style={{ transform: t }}
            />
          ))}
        </div>
      </div>
    );
  }
  return null;
}
