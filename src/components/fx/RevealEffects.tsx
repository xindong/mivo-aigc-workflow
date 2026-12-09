import { useEffect, useRef, useState } from "react";

/**
 * 结果揭示特效（一次性，约 1.2s）：
 * - 光扫：一道斜向高光掠过画面（仅 transform）
 * - 光晕闪：径向渐变淡入淡出（仅 opacity）
 * - 星屑：工作流整体完成时从中心迸发的小光点（≤ 14 个，transform + opacity）
 * 全部不使用 blur 滤镜 / backdrop-filter，开销可忽略。
 */
const SPARKS = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2 + (i % 2) * 0.22;
  const dist = 110 + ((i * 53) % 130);
  return {
    key: i,
    dx: Math.round(Math.cos(angle) * dist),
    dy: Math.round(Math.sin(angle) * dist * 0.62),
    size: 3 + (i % 3),
    color: i % 3 === 0 ? "#ffffff" : i % 3 === 1 ? "#ac98ff" : "#58e0d1",
    delay: (i % 5) * 0.03,
  };
});

export function RevealEffects({ final = false }: { final?: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[25] overflow-hidden">
      <div className="reveal-flash absolute inset-0" />
      <div className="reveal-sweep absolute inset-y-0 -left-1/4 w-1/2" />
      {final && (
        <div className="absolute top-1/2 left-1/2">
          {SPARKS.map((sp) => (
            <span
              key={sp.key}
              className="reveal-spark absolute rounded-full"
              style={
                {
                  width: sp.size,
                  height: sp.size,
                  background: sp.color,
                  boxShadow: `0 0 6px ${sp.color}`,
                  animationDelay: `${sp.delay}s`,
                  "--dx": `${sp.dx}px`,
                  "--dy": `${sp.dy}px`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** 监听一组 id→状态，返回「刚刚完成」的 id 集合（保持 ms 毫秒后自动清空）。 */
export function useJustCompleted(
  statuses: Record<string, string>,
  isDone: (s: string) => boolean,
  scopeKey: string,
  ms = 1100,
): Set<string> {
  const prev = useRef<{ scope: string; map: Record<string, string> } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const signature = JSON.stringify(statuses);

  // biome-ignore lint/correctness/useExhaustiveDependencies: signature 代表 statuses 的内容
  useEffect(() => {
    const last = prev.current;
    prev.current = { scope: scopeKey, map: { ...statuses } };
    if (!last || last.scope !== scopeKey) return;
    const ids = Object.keys(statuses).filter(
      (id) => id in last.map && isDone(statuses[id] ?? "") && !isDone(last.map[id] ?? ""),
    );
    if (ids.length === 0) return;
    setFresh(new Set(ids));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setFresh(new Set()), ms);
  }, [signature, scopeKey]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return fresh;
}
