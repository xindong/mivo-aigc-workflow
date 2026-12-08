import { PromptComposer } from "@/features/composer/PromptComposer";
import { CAPABILITY_PRESETS, QUICK_SPARKS, WORKFLOW_PRESETS } from "@/lib/mock-catalog";
import type { TargetSelection } from "@/lib/studio-types";
import { MANUS_EASE, cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studio-store";
import {
  ArrowRight,
  Box,
  Film,
  GitBranch,
  Image as ImageIcon,
  Sparkles,
  Wand2,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { InspirationWall } from "./InspirationWall";

const ROTATING = ["电影预告", "反转广告", "3D 角色", "番剧分镜", "品牌 VI"];

type ModeKey = "auto" | "image" | "video" | "model3d" | "tool" | "flow";

const MODES: Array<{ key: ModeKey; label: string; Icon: typeof ImageIcon }> = [
  { key: "auto", label: "全能", Icon: Sparkles },
  { key: "image", label: "图片", Icon: ImageIcon },
  { key: "video", label: "视频", Icon: Film },
  { key: "model3d", label: "3D", Icon: Box },
  { key: "tool", label: "工具", Icon: Wand2 },
  { key: "flow", label: "创作流", Icon: GitBranch },
];

function modeOf(target: TargetSelection): ModeKey {
  if (target.type === "auto") return "auto";
  if (target.type === "workflow") return "flow";
  const cap = CAPABILITY_PRESETS.find((c) => c.id === target.id);
  if (!cap || cap.mediaKind === "llm" || cap.mediaKind === "audio") return "auto";
  return cap.mediaKind;
}

function targetForMode(mode: ModeKey): TargetSelection {
  if (mode === "auto") return { type: "auto" };
  if (mode === "flow") return { type: "workflow", id: WORKFLOW_PRESETS[0]?.id ?? "" };
  const cap = CAPABILITY_PRESETS.find((c) => c.mediaKind === mode);
  return cap ? { type: "capability", id: cap.id } : { type: "auto" };
}

function RotatingWord() {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setIdx((i) => (i + 1) % ROTATING.length), 2600);
    return () => window.clearInterval(id);
  }, []);
  const word = ROTATING[idx] ?? "";
  return (
    <motion.span
      layout
      className="relative -mx-[0.12em] inline-flex overflow-hidden px-[0.12em] pt-[0.04em] pb-[0.2em] -mb-[0.16em] align-bottom"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={word}
          initial={{ y: "80%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={{ y: "-80%", opacity: 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 24 }}
          className="spectrum-text inline-block px-[0.04em] whitespace-nowrap"
        >
          {word}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
}

const LINE_ONE = "一句话，".split("");

export function HeroStage() {
  const { target, setTarget, submitPrompt } = useStudioStore();
  const mode = modeOf(target);

  return (
    <section className="thin-scroll relative min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[820px] flex-col items-center px-5 pt-[6vh] pb-12 sm:pt-[8.5vh]">
        {/* Announcement pill */}
        <motion.button
          type="button"
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 20, delay: 0.05 }}
          onClick={() => setTarget({ type: "workflow", id: "wf.cinema-json-storyboard" })}
          className="group mb-7 inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface/70 py-1 pr-3 pl-1 text-[12px] text-ink-secondary shadow-sm backdrop-blur-md cursor-pointer"
        >
          <span className="inline-flex items-center gap-1 rounded-full bg-ink px-2 py-0.5 text-[10.5px] font-semibold text-canvas">
            <Zap className="size-3 fill-sun text-sun" strokeWidth={0} />
            LIVE
          </span>
          <span>16 项 Mivo 真实能力 × 10 套复杂多步工作流已接入</span>
          <ArrowRight className="size-3.5 transition-transform duration-300 group-hover:translate-x-1" />
        </motion.button>

        {/* Headline */}
        <h1
          className="mb-4 text-center font-serif text-[clamp(42px,7vw,82px)] leading-[1.02] tracking-[-0.025em] text-ink select-none"
          style={{ perspective: 600 }}
        >
          <span className="block">
            {LINE_ONE.map((ch, i) => (
              <motion.span
                key={`${ch}${i.toString()}`}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 200, damping: 22, delay: 0.06 + i * 0.05 }}
                className="inline-block"
              >
                {ch}
              </motion.span>
            ))}
          </span>
          <motion.span
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3, ease: MANUS_EASE }}
            className="block"
          >
            变成你的 <RotatingWord />
          </motion.span>
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.6, ease: MANUS_EASE }}
          className="mb-8 max-w-[500px] text-center text-[15px] leading-relaxed text-ink-secondary"
        >
          Mivo 图像、视频、3D 与后期工具，配以你的自定义 LLM —— 一键驱动全链路多节点创作。
        </motion.p>

        {/* Mode dock */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.7, ease: MANUS_EASE }}
          className="thin-scroll mb-4 flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-line bg-surface/60 p-1 shadow-sm backdrop-blur-xl"
        >
          {MODES.map(({ key, label, Icon }) => {
            const active = mode === key;
            return (
              <motion.button
                key={key}
                type="button"
                onClick={() => setTarget(targetForMode(key))}
                className={cn(
                  "relative flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors cursor-pointer",
                  active ? "text-white" : "text-ink-secondary hover:text-ink",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="hero-mode-pill"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-full bg-gradient-to-br from-primary to-primary-strong shadow-[0_8px_22px_-8px_rgba(116,94,245,0.8)]"
                  />
                )}
                <motion.span
                  className="relative flex"
                  animate={active ? { rotate: [0, -14, 10, 0] } : {}}
                  transition={{ duration: 0.5 }}
                >
                  <Icon className="size-4" strokeWidth={1.9} />
                </motion.span>
                <span className="relative">{label}</span>
              </motion.button>
            );
          })}
        </motion.div>

        {/* Composer */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 160, damping: 20, delay: 0.75 }}
          className="relative z-30 w-full"
        >
          <PromptComposer />
        </motion.div>

        {/* Sparks */}
        <motion.div
          initial="hidden"
          animate="show"
          variants={{ show: { transition: { staggerChildren: 0.06, delayChildren: 0.95 } } }}
          className="mt-5 flex flex-wrap items-center justify-center gap-2"
        >
          {QUICK_SPARKS.map((spark) => (
            <motion.button
              key={spark.label}
              type="button"
              variants={{
                hidden: { opacity: 0, y: 8 },
                show: { opacity: 1, y: 0 },
              }}
              whileHover={{ y: -2 }}
              transition={{ type: "spring", stiffness: 400, damping: 22 }}
              onClick={() => void submitPrompt({ prompt: spark.prompt, target: spark.target })}
              className="group inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface/60 px-3.5 py-1.5 text-[12.5px] text-ink-secondary backdrop-blur-md transition-colors hover:border-ink/30 hover:bg-surface hover:text-ink cursor-pointer"
            >
              <span className="size-1.5 rounded-full bg-gradient-to-br from-primary to-aqua" />
              <span>{spark.label}</span>
            </motion.button>
          ))}
        </motion.div>
      </div>

      <InspirationWall />
    </section>
  );
}
