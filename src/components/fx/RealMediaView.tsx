import { GenerativeArt } from "@/components/fx/GenerativeArt";
import { MediaOverlay } from "@/components/fx/MediaOverlay";
import type { ArtifactOutput } from "@/lib/studio-types";
import { cn } from "@/lib/utils";
import { Box, Music2, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useRef, useState } from "react";

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function AudioStagePlayer({
  art,
  isLightbox = false,
}: {
  art: ArtifactOutput;
  isLightbox?: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(art.durationSec ?? 0);
  const [failed, setFailed] = useState(false);

  if (!art.mediaUrl || failed) {
    return (
      <>
        <GenerativeArt seed={art.id} palette={art.palette} accent={art.accent} />
        <MediaOverlay kind="audio" large />
      </>
    );
  }

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  const toggleMute = () => {
    const el = audioRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setMuted(el.muted);
  };

  const handleSeek = (val: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = val;
    setCurrentTime(val);
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#0e0b22] via-[#171232] to-[#0a0a14]">
      <div className="pointer-events-none absolute inset-0 opacity-35">
        <GenerativeArt seed={art.id} palette={art.palette} accent={art.accent} animate={false} />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-black/50" />

      {/* biome-ignore lint/a11y/useMediaCaption: music/voice demo audio without caption track */}
      <audio
        ref={audioRef}
        src={art.mediaUrl}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => setPlaying(false)}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
        onError={() => setFailed(true)}
      />

      <div
        className={cn(
          "relative z-10 flex w-full max-w-[600px] flex-col gap-5 px-6",
          isLightbox ? "py-6" : "pt-10 pb-20",
        )}
      >
        <div className="rounded-[20px] bg-[#12101f]/86 p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] ring-1 ring-white/15">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? "暂停音频" : "播放音频"}
              className="flex size-14 shrink-0 cursor-pointer items-center justify-center rounded-full bg-gradient-to-br from-primary to-[#937bf9] text-white shadow-[0_12px_28px_-8px_rgba(116,94,245,0.85)] ring-1 ring-white/25 transition-colors hover:bg-primary-strong"
            >
              {playing ? (
                <Pause className="size-6 fill-current" strokeWidth={0} />
              ) : (
                <Play className="ml-0.5 size-6 fill-current" strokeWidth={0} />
              )}
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/20 px-2 py-0.5 font-mono text-[10px] font-medium text-lavender ring-1 ring-primary/35">
                  <Music2 className="size-3" />
                  AUDIO
                </span>
                {art.fileName && (
                  <span className="truncate font-mono text-[11px] text-white/55">
                    {art.fileName}
                  </span>
                )}
              </div>
              <div className="mt-1 truncate text-[16px] font-semibold text-white">{art.title}</div>
              <div className="font-mono text-[11px] text-white/50">
                {art.dimensions ?? art.meta}
              </div>
            </div>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? "取消静音" : "静音"}
              className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white/80 ring-1 ring-white/15 transition-colors hover:bg-white/20 hover:text-white"
            >
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
          </div>

          {/* Reactive waveform bars */}
          <div className="mt-5 flex h-16 items-end justify-between gap-[3px] px-1">
            {Array.from({ length: 34 }, (_, i) => {
              const barPct = (i / 33) * 100;
              const passed = barPct <= progressPct;
              const h = 24 + ((i * 43 + 17) % 72);
              return (
                <span
                  key={`bar-${i.toString()}`}
                  className={cn(
                    "w-full max-w-[6px] rounded-full transition-colors duration-200",
                    passed ? "bg-gradient-to-t from-primary to-aqua" : "bg-white/22",
                    playing && "eq-bar",
                  )}
                  style={{
                    height: `${h}%`,
                    animationDelay: playing ? `${(i % 7) * -0.15}s` : undefined,
                    animationDuration: playing ? `${0.75 + (i % 5) * 0.12}s` : undefined,
                  }}
                />
              );
            })}
          </div>

          {/* Seekbar & timing */}
          <div className="mt-4 flex items-center gap-3">
            <span className="w-10 font-mono text-[11px] text-white/65 tabular-nums">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.1}
              value={Math.min(currentTime, duration || 1)}
              onChange={(e) => handleSeek(Number(e.target.value))}
              aria-label="音频播放进度"
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-primary"
            />
            <span className="w-10 text-right font-mono text-[11px] text-white/50 tabular-nums">
              {formatTime(duration)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Full stage / lightbox media renderer supporting real images of extreme ratios,
 * playable real videos with unobstructed controls, interactive real MP3 audio,
 * and 3D GLB wireframe placeholders.
 */
export function StageMediaView({
  art,
  isLightbox = false,
}: {
  art: ArtifactOutput;
  isLightbox?: boolean;
}) {
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const mediaKey = `${art.id}:${art.mediaUrl ?? ""}`;
  const hasError = failedKey === mediaKey;

  if (art.kind === "image" && art.mediaUrl && !hasError) {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0c0c14]">
        {/* Light static ambient backdrop so extreme 3:1 / 9:21 ratios feel cinematic */}
        <img
          src={art.mediaUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover opacity-26 blur-lg"
        />
        <div className="pointer-events-none absolute inset-0 bg-black/40" />
        <div
          className={cn(
            "relative z-10 flex h-full w-full items-center justify-center",
            isLightbox ? "p-4 sm:p-6" : "px-12 pt-12 pb-22 sm:px-14",
          )}
        >
          <img
            src={art.mediaUrl}
            alt={art.title}
            onError={() => setFailedKey(mediaKey)}
            className="max-h-full max-w-full rounded-[12px] object-contain shadow-[0_24px_60px_-20px_rgba(0,0,0,0.88)] ring-1 ring-white/12"
          />
        </div>
      </div>
    );
  }

  if (art.kind === "video" && art.mediaUrl && !hasError) {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#0c0b16] via-[#131122] to-[#09090f]">
        <div className="pointer-events-none absolute inset-0 opacity-20">
          <GenerativeArt seed={art.id} palette={art.palette} accent={art.accent} animate={false} />
        </div>
        <div
          className={cn(
            "relative z-10 flex h-full w-full items-center justify-center",
            isLightbox ? "p-4 sm:p-6" : "px-12 pt-12 pb-24 sm:px-14",
          )}
        >
          <video
            key={art.id}
            src={art.mediaUrl}
            controls
            autoPlay
            muted
            loop
            playsInline
            onError={() => setFailedKey(mediaKey)}
            className="max-h-full max-w-full rounded-[12px] bg-black object-contain shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] ring-1 ring-white/15"
          />
        </div>
      </div>
    );
  }

  if (art.kind === "audio") {
    return <AudioStagePlayer key={art.id} art={art} isLightbox={isLightbox} />;
  }

  if (art.kind === "model3d") {
    return (
      <div className="relative h-full w-full overflow-hidden">
        <GenerativeArt seed={art.id} palette={art.palette} accent={art.accent} />
        <MediaOverlay kind="model3d" large />
        <div className="pointer-events-none absolute inset-x-0 bottom-24 z-10 flex justify-center px-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-black/70 px-3.5 py-1.5 text-[11.5px] text-white/85 ring-1 ring-white/18">
            <Box className="size-3.5 text-aqua" />
            <span>3D 网格占位预览</span>
            {art.fileName && (
              <span className="font-mono text-[10.5px] text-white/55">{art.fileName}</span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <GenerativeArt seed={art.id} palette={art.palette} accent={art.accent} />
      <MediaOverlay kind={art.kind} large />
    </>
  );
}

/**
 * Thumbnail media renderer for Floating Filmstrip, Compare Grid, and left TaskListPane cards.
 */
export function ThumbMediaView({
  art,
  mode = "card",
  className,
}: {
  art: ArtifactOutput;
  mode?: "strip" | "grid" | "card";
  className?: string;
}) {
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const mediaKey = `${art.id}:${art.mediaUrl ?? ""}`;
  const hasError = failedKey === mediaKey;

  if (art.kind === "image" && art.mediaUrl && !hasError) {
    if (mode === "grid") {
      return (
        <div
          className={cn(
            "relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#16161f] to-[#0b0b10]",
            className,
          )}
        >
          <img
            src={art.mediaUrl}
            alt={art.title}
            onError={() => setFailedKey(mediaKey)}
            className="h-full w-full object-contain p-1.5"
          />
        </div>
      );
    }

    return (
      <img
        src={art.mediaUrl}
        alt={art.title}
        onError={() => setFailedKey(mediaKey)}
        className={cn("h-full w-full object-cover", className)}
      />
    );
  }

  if (art.kind === "video" && art.mediaUrl && !hasError) {
    return (
      <div className={cn("relative h-full w-full overflow-hidden bg-[#0c0c14]", className)}>
        <video
          src={`${art.mediaUrl}#t=0.1`}
          muted
          playsInline
          preload="metadata"
          onError={() => setFailedKey(mediaKey)}
          className={cn("h-full w-full", mode === "grid" ? "object-contain p-1" : "object-cover")}
        />
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span
            className={cn(
              "flex items-center justify-center rounded-full bg-black/50 text-white ring-1 ring-white/30 backdrop-blur-sm",
              mode === "strip" ? "size-4" : "size-8",
            )}
          >
            <Play
              className={cn("fill-current", mode === "strip" ? "ml-0.5 size-2" : "ml-0.5 size-3.5")}
              strokeWidth={0}
            />
          </span>
        </span>
      </div>
    );
  }

  if (art.kind === "audio") {
    return (
      <div className={cn("relative h-full w-full overflow-hidden bg-[#131026]", className)}>
        <GenerativeArt seed={art.id} palette={art.palette} accent={art.accent} animate={false} />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
          {mode === "strip" ? (
            <Music2 className="size-3.5 text-white/90" />
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              <span className="flex size-8 items-center justify-center rounded-full bg-primary/35 text-white ring-1 ring-white/25 backdrop-blur-sm">
                <Music2 className="size-4" />
              </span>
              {art.durationSec && (
                <span className="rounded-full bg-black/45 px-2 py-0.5 font-mono text-[9.5px] text-white/80">
                  {formatTime(art.durationSec)}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={cn("relative h-full w-full overflow-hidden", className)}>
      <GenerativeArt seed={art.id} palette={art.palette} accent={art.accent} animate={false} />
      {mode === "strip" ? (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
          <Box className="size-3.5 text-white/90" />
        </span>
      ) : (
        <MediaOverlay kind={art.kind} />
      )}
    </div>
  );
}
