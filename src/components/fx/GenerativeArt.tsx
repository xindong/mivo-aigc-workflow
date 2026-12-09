import { cn } from "@/lib/utils";
import { useId, useMemo } from "react";

export type ArtStyle = "bloom" | "dune" | "orbit" | "prism" | "tide";

const STYLES: ArtStyle[] = ["bloom", "dune", "orbit", "prism", "tide"];

function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface GenerativeArtProps {
  seed: string;
  palette: [string, string, string];
  accent: string;
  style?: ArtStyle;
  animate?: boolean;
  className?: string;
}

const W = 400;
const H = 300;

/**
 * Deterministic, seed-driven SVG artwork. Stands in for real generated media
 * until the SDK bridge returns actual URLs — but looks like a finished piece.
 */
export function GenerativeArt({
  seed,
  palette,
  accent,
  style,
  animate = true,
  className,
}: GenerativeArtProps) {
  const uid = useId().replace(/:/g, "");
  const [c0, c1, c2] = palette;

  const art = useMemo(() => {
    const rnd = mulberry(hash(seed));
    const chosen: ArtStyle = style ?? STYLES[Math.floor(rnd() * STYLES.length)] ?? "bloom";
    const angle = Math.floor(rnd() * 360);
    const blobs = Array.from({ length: 5 }, (_, i) => ({
      cx: 40 + rnd() * (W - 80),
      cy: 30 + rnd() * (H - 60),
      r: 50 + rnd() * 90,
      color: [accent, c2, c1, accent, c2][i] ?? accent,
      op: 0.45 + rnd() * 0.45,
    }));
    const dunes = Array.from({ length: 5 }, (_, i) => {
      const base = 130 + i * 36 + rnd() * 10;
      const amp = 14 + rnd() * 26;
      const p1 = rnd() * W;
      const p2 = rnd() * W;
      return {
        d: `M -20 ${base} C ${p1} ${base - amp}, ${p2} ${base + amp}, ${W + 20} ${base - amp * 0.4} L ${W + 20} ${H + 20} L -20 ${H + 20} Z`,
        op: 0.35 + i * 0.14,
      };
    });
    const stars = Array.from({ length: 26 }, () => ({
      x: rnd() * W,
      y: rnd() * H * 0.7,
      r: 0.4 + rnd() * 1.3,
      o: 0.3 + rnd() * 0.7,
    }));
    const shards = Array.from({ length: 6 }, () => {
      const x = rnd() * W;
      const y = rnd() * H;
      const s = 60 + rnd() * 120;
      const a = rnd() * Math.PI * 2;
      const pts = [0, 1, 2]
        .map((k) => {
          const t = a + (k * Math.PI * 2) / 3 + rnd() * 0.6;
          return `${(x + Math.cos(t) * s).toFixed(1)},${(y + Math.sin(t) * s).toFixed(1)}`;
        })
        .join(" ");
      return { pts, op: 0.18 + rnd() * 0.4 };
    });
    const waves = Array.from({ length: 9 }, (_, i) => {
      const y = 60 + i * 26;
      const amp = 10 + rnd() * 22;
      const ph = rnd() * W;
      return `M -20 ${y} Q ${ph * 0.5} ${y - amp}, ${W / 2} ${y} T ${W + 20} ${y}`;
    });
    const sun = { cx: 80 + rnd() * (W - 160), cy: 70 + rnd() * 70, r: 34 + rnd() * 34 };
    return { chosen, angle, blobs, dunes, stars, shards, waves, sun };
  }, [seed, style, accent, c1, c2]);

  const gBg = `bg-${uid}`;
  const gSun = `sun-${uid}`;
  const gOrb = `orb-${uid}`;
  const gGlow = `glow-${uid}`;
  const gVig = `vig-${uid}`;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      className={cn("block h-full w-full", animate && "art-anim", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={gBg}
          gradientTransform={`rotate(${(art.angle % 90) + 20} 0.5 0.5)`}
          x1="0"
          y1="0"
          x2="1"
          y2="1"
        >
          <stop offset="0" stopColor={c0} />
          <stop offset="0.55" stopColor={c1} />
          <stop offset="1" stopColor={c2} />
        </linearGradient>
        <radialGradient id={gSun}>
          <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
          <stop offset="0.35" stopColor={accent} stopOpacity="0.95" />
          <stop offset="1" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={gOrb} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="0.25" stopColor={c2} />
          <stop offset="0.7" stopColor={accent} />
          <stop offset="1" stopColor={c0} />
        </radialGradient>
        <radialGradient id={gGlow}>
          <stop offset="0" stopColor={accent} stopOpacity="0.55" />
          <stop offset="1" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={gVig} cx="0.5" cy="0.5" r="0.75">
          <stop offset="0.45" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.4" />
        </radialGradient>
      </defs>

      <rect width={W} height={H} fill={`url(#${gBg})`} />

      {art.chosen === "bloom" && (
        <g>
          {art.blobs.map((b, i) => (
            <g key={`b${i.toString()}`}>
              <radialGradient id={`${gBg}-b${i}`}>
                <stop offset="0" stopColor={b.color} stopOpacity="1" />
                <stop offset="1" stopColor={b.color} stopOpacity="0" />
              </radialGradient>
              <circle
                className={i % 2 === 0 ? "art-float" : "art-float-2"}
                cx={b.cx}
                cy={b.cy}
                r={b.r * 1.5}
                fill={`url(#${gBg}-b${i})`}
                opacity={b.op}
              />
            </g>
          ))}
        </g>
      )}

      {art.chosen === "dune" && (
        <g>
          <circle
            className="art-pulse"
            cx={art.sun.cx}
            cy={art.sun.cy}
            r={art.sun.r * 2.4}
            fill={`url(#${gSun})`}
          />
          {art.dunes.map((d, i) => (
            <path
              key={`d${i.toString()}`}
              className={i === 1 ? "art-float-2" : undefined}
              d={d.d}
              fill={c0}
              opacity={d.op}
            />
          ))}
        </g>
      )}

      {art.chosen === "orbit" && (
        <g>
          {art.stars.map((s, i) => (
            <circle key={`s${i.toString()}`} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o} />
          ))}
          <circle cx={W / 2} cy={H / 2 + 10} r={150} fill={`url(#${gGlow})`} />
          <g className="art-spin">
            {[150, 128, 106].map((rx, i) => (
              <ellipse
                key={rx}
                cx={W / 2}
                cy={H / 2 + 10}
                rx={rx}
                ry={rx * 0.28}
                fill="none"
                stroke={i === 0 ? accent : "#fff"}
                strokeOpacity={0.35 + i * 0.15}
                strokeWidth={i === 0 ? 1.6 : 0.8}
                transform={`rotate(-18 ${W / 2} ${H / 2 + 10})`}
              />
            ))}
          </g>
          <circle className="art-pulse" cx={W / 2} cy={H / 2 + 10} r={62} fill={`url(#${gOrb})`} />
        </g>
      )}

      {art.chosen === "prism" && (
        <g style={{ mixBlendMode: "screen" }}>
          <g>
            {art.shards.map((s, i) => (
              <polygon
                key={`p${i.toString()}`}
                className={i % 2 === 0 ? "art-float" : "art-float-2"}
                points={s.pts}
                fill={i % 3 === 0 ? accent : i % 3 === 1 ? c2 : "#fff"}
                opacity={s.op}
              />
            ))}
          </g>
          {art.shards.slice(0, 3).map((s, i) => (
            <polygon
              key={`pl${i.toString()}`}
              points={s.pts}
              fill="none"
              stroke="#fff"
              strokeOpacity="0.45"
              strokeWidth="0.8"
            />
          ))}
        </g>
      )}

      {art.chosen === "tide" && (
        <g>
          <circle
            cx={art.sun.cx}
            cy={art.sun.cy}
            r={art.sun.r * 2}
            fill={`url(#${gSun})`}
            className="art-pulse"
          />
          <g className="art-float">
            {art.waves.map((d, i) => (
              <path
                key={`w${i.toString()}`}
                d={d}
                fill="none"
                stroke={i % 2 === 0 ? "#fff" : accent}
                strokeOpacity={0.15 + (i / art.waves.length) * 0.6}
                strokeWidth={1 + i * 0.25}
              />
            ))}
          </g>
        </g>
      )}

      {/* Cinematic vignette */}
      <rect width={W} height={H} fill={`url(#${gVig})`} />
    </svg>
  );
}
