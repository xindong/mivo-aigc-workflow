import type {
  FilledSlotAsset,
  PresetAssetItem,
  WorkflowAssetSlot,
  WorkflowOptionDef,
  WorkflowPreset,
} from "@/lib/studio-types";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studio-store";
import {
  Check,
  ChevronDown,
  Cloud,
  ImagePlus,
  Library,
  Music2,
  Pause,
  Play,
  Upload,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ChangeEvent, useEffect, useRef, useState } from "react";

function useOutsideClose(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
  return ref;
}

/**
 * Visual-first asset tile: image/audio takes center stage with clean scrims;
 * no nested mini-cards or cluttered icon rows.
 */
export function VisualSlotTile({
  slot,
  value,
  tall = false,
  alignUp = false,
  showPresets = true,
  onSelectPreset,
  onPickFromMivo,
  onUpload,
  onClear,
}: {
  slot: WorkflowAssetSlot;
  value?: FilledSlotAsset;
  tall?: boolean;
  alignUp?: boolean;
  showPresets?: boolean;
  onSelectPreset: (preset: PresetAssetItem) => void;
  onPickFromMivo: () => void;
  onUpload: (file: File) => void;
  onClear: () => void;
}) {
  const [openPresets, setOpenPresets] = useState(false);
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hostRef = useOutsideClose(openPresets, () => setOpenPresets(false));

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const togglePreviewAudio = (url: string) => {
    if (playingUrl === url && audioRef.current) {
      audioRef.current.pause();
      setPlayingUrl(null);
      return;
    }
    audioRef.current?.pause();
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onended = () => setPlayingUrl(null);
    void audio
      .play()
      .then(() => setPlayingUrl(url))
      .catch(() => setPlayingUrl(null));
  };

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUpload(file);
    e.target.value = "";
  };

  const missingRequired = Boolean(slot.required && !value);
  const tileHeight = tall ? "h-[152px]" : "h-[72px]";

  return (
    <div ref={hostRef} className="relative">
      <input
        ref={fileRef}
        type="file"
        accept={slot.mediaKind === "audio" ? "audio/*" : "image/*"}
        onChange={handleFile}
        className="hidden"
      />

      {value ? (
        /* Filled state: full-bleed visual frame */
        <div
          className={cn(
            "group relative w-full overflow-hidden rounded-[10px] bg-stage-3 ring-1 ring-white/12 transition-[box-shadow,border-color] duration-200 hover:ring-primary/60",
            tileHeight,
          )}
        >
          {value.mediaKind === "image" ? (
            <>
              <img src={value.url} alt={value.name} className="h-full w-full object-cover" />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/82 via-black/25 to-black/30" />
            </>
          ) : (
            <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#1b153a] via-[#131026] to-[#0e1924]">
              {/* Subtle audio waveform backdrop */}
              <div className="pointer-events-none flex h-8 items-end gap-[3px] opacity-35">
                {Array.from({ length: 18 }, (_, i) => (
                  <span
                    key={`w-${i.toString()}`}
                    className={cn(
                      "w-[2.5px] rounded-full bg-gradient-to-t from-primary to-aqua",
                      playingUrl === value.url && "eq-bar",
                    )}
                    style={{
                      height: `${28 + ((i * 37) % 68)}%`,
                      animationDelay: `${(i % 6) * -0.14}s`,
                    }}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => togglePreviewAudio(value.url)}
                aria-label={playingUrl === value.url ? "暂停试听" : "试听音轨"}
                className="absolute flex size-8 cursor-pointer items-center justify-center rounded-full bg-primary/85 text-white shadow-md ring-1 ring-white/25 transition-colors hover:bg-primary"
              >
                {playingUrl === value.url ? (
                  <Pause className="size-3.5 fill-current" strokeWidth={0} />
                ) : (
                  <Play className="ml-0.5 size-3.5 fill-current" strokeWidth={0} />
                )}
              </button>
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />
            </div>
          )}

          {/* Top bar: slot label + source badge + subtle remove on hover */}
          <div className="absolute inset-x-2 top-1.5 flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10.5px] font-medium text-white/95">
              <span>{slot.label}</span>
              {value.source === "mivo" && (
                <span className="rounded bg-primary/80 px-1 py-px font-mono text-[8.5px] leading-none text-white">
                  Mivo
                </span>
              )}
              {slot.required && <span className="size-1.5 rounded-full bg-mint" />}
            </span>
            <button
              type="button"
              onClick={() => {
                audioRef.current?.pause();
                setPlayingUrl(null);
                onClear();
              }}
              aria-label={`移除${slot.label}`}
              className="flex size-5 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white/75 opacity-0 transition-all group-hover:opacity-100 hover:bg-danger hover:text-white focus:opacity-100"
            >
              <X className="size-3" />
            </button>
          </div>

          {/* Bottom bar: asset name + clean swap actions */}
          <div className="absolute inset-x-2 bottom-1.5 flex items-center justify-between gap-1.5">
            <span className="truncate text-[11px] font-medium text-white/90 drop-shadow-sm">
              {value.name}
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onPickFromMivo}
                title="从 Mivo 资产库更换"
                className="inline-flex h-5 cursor-pointer items-center gap-0.5 rounded-full bg-black/65 px-1.5 text-[10px] font-medium text-lavender transition-colors hover:bg-primary hover:text-white"
              >
                <Cloud className="size-2.5" />
                <span>Mivo</span>
              </button>
              {showPresets && slot.presets.length > 0 && (
                <button
                  type="button"
                  onClick={() => setOpenPresets((v) => !v)}
                  title="更换预制素材"
                  className={cn(
                    "inline-flex h-5 cursor-pointer items-center gap-0.5 rounded-full px-1.5 text-[10px] font-medium transition-colors",
                    openPresets
                      ? "bg-primary text-white"
                      : "bg-black/60 text-white/85 hover:bg-primary hover:text-white",
                  )}
                >
                  <Library className="size-2.5" />
                  <span>预制</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                title="上传本地文件"
                aria-label="上传本地文件"
                className="flex size-5 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white/85 transition-colors hover:bg-white hover:text-canvas"
              >
                <Upload className="size-2.5" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Empty state: quiet dashed drop-well */
        <div
          className={cn(
            "group relative flex w-full flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed px-3 transition-colors",
            tileHeight,
            missingRequired
              ? "border-warn/65 bg-warn/[0.06]"
              : "border-white/14 bg-white/[0.02] hover:border-white/28 hover:bg-white/[0.035]",
          )}
        >
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-ink-secondary">
            {slot.mediaKind === "audio" ? (
              <Music2
                className={cn("size-3.5", missingRequired ? "text-warn" : "text-ink-muted")}
              />
            ) : (
              <ImagePlus
                className={cn("size-3.5", missingRequired ? "text-warn" : "text-ink-muted")}
              />
            )}
            <span className={cn(missingRequired && "text-warn")}>{slot.label}</span>
            {slot.required && (
              <span className="rounded-full bg-warn/20 px-1.5 py-px font-mono text-[9px] text-warn">
                必填
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1">
            <button
              type="button"
              onClick={onPickFromMivo}
              className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-full bg-primary/22 px-2 text-[10.5px] font-medium text-lavender transition-colors hover:bg-primary hover:text-white"
            >
              <Cloud className="size-2.5" />
              Mivo 资产库
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-full bg-white/[0.08] px-2 text-[10.5px] text-ink transition-colors hover:bg-primary hover:text-white"
            >
              <Upload className="size-2.5" />
              上传
            </button>
            {showPresets && slot.presets.length > 0 && (
              <button
                type="button"
                onClick={() => setOpenPresets((v) => !v)}
                className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-full bg-white/[0.05] px-2 text-[10.5px] text-ink-secondary transition-colors hover:bg-primary hover:text-white"
              >
                <Library className="size-2.5" />
                预制
              </button>
            )}
          </div>
        </div>
      )}

      {/* Preset library popover */}
      <AnimatePresence>
        {openPresets && (
          <motion.div
            initial={{ opacity: 0, y: alignUp ? 4 : -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: alignUp ? 4 : -4 }}
            transition={{ duration: 0.14 }}
            className={cn(
              "absolute left-0 z-50 w-[264px] max-w-[calc(100vw-48px)] rounded-[10px] border border-line-strong bg-surface p-2.5 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.88)]",
              alignUp ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]",
            )}
          >
            <div className="mb-2 flex items-center justify-between px-0.5">
              <span className="text-[11px] font-medium text-ink-secondary">选择{slot.label}</span>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] text-ink-secondary transition-colors hover:bg-primary hover:text-white"
              >
                <Upload className="size-2.5" />
                本地上传
              </button>
            </div>

            {slot.mediaKind === "image" ? (
              <div className="grid grid-cols-2 gap-1.5">
                {slot.presets.map((preset) => {
                  const selected = value?.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onSelectPreset(preset);
                        setOpenPresets(false);
                      }}
                      className={cn(
                        "relative cursor-pointer overflow-hidden rounded-[10px] bg-stage-3 text-left ring-1 transition-all",
                        selected ? "ring-2 ring-primary" : "ring-white/10 hover:ring-white/35",
                      )}
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden">
                        <img
                          src={preset.url}
                          alt={preset.label}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="px-2 py-1.5">
                        <div className="truncate text-[11px] font-medium text-ink">
                          {preset.label}
                        </div>
                        {preset.meta && (
                          <div className="truncate font-mono text-[9px] text-ink-muted">
                            {preset.meta}
                          </div>
                        )}
                      </div>
                      {selected && (
                        <span className="absolute top-1.5 right-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-white">
                          <Check className="size-2.5" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                {slot.presets.map((preset) => {
                  const selected = value?.presetId === preset.id;
                  const isPlaying = playingUrl === preset.url;
                  return (
                    <div
                      key={preset.id}
                      className={cn(
                        "flex items-center gap-2 rounded-[10px] p-1.5 ring-1 transition-colors",
                        selected
                          ? "bg-primary/15 ring-primary/60"
                          : "bg-canvas/60 ring-white/[0.06] hover:bg-white/[0.05]",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => togglePreviewAudio(preset.url)}
                        aria-label={isPlaying ? "暂停试听" : "试听"}
                        className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary/25 text-lavender hover:bg-primary hover:text-white"
                      >
                        {isPlaying ? (
                          <Pause className="size-3 fill-current" strokeWidth={0} />
                        ) : (
                          <Play className="ml-0.5 size-3 fill-current" strokeWidth={0} />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          audioRef.current?.pause();
                          setPlayingUrl(null);
                          onSelectPreset(preset);
                          setOpenPresets(false);
                        }}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <div className="truncate text-[11.5px] font-medium text-ink">
                          {preset.label}
                        </div>
                        {preset.meta && (
                          <div className="truncate font-mono text-[9.5px] text-ink-muted">
                            {preset.meta}
                          </div>
                        )}
                      </button>
                      {selected && <Check className="size-3.5 shrink-0 text-primary" />}
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Compact inline option chip for the bottom toolbar — replaces noisy 12-pill walls
 * with clean director-grade dropdown chips.
 */
function OptionChip({
  option,
  value,
  alignUp = false,
  onChange,
}: {
  option: WorkflowOptionDef;
  value: string;
  alignUp?: boolean;
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const hostRef = useOutsideClose(open, () => setOpen(false));

  return (
    <div
      ref={hostRef}
      className="min-w-0 max-w-full border-r border-line last:border-r-0 sm:relative"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title={`${option.label}：${value}`}
        className={cn(
          "flex h-[26px] max-w-full cursor-pointer items-center gap-1 px-2 text-[11px] transition-colors",
          open
            ? "bg-primary/20 text-lavender"
            : "text-ink-secondary hover:bg-white/[0.07] hover:text-ink",
        )}
      >
        <span className="truncate font-medium text-ink/90">{value}</span>
        <ChevronDown
          className={cn(
            "size-3 shrink-0 opacity-55 transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: alignUp ? 4 : -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: alignUp ? 4 : -4 }}
            transition={{ duration: 0.13 }}
            className={cn(
              "absolute right-2.5 left-2.5 z-50 min-w-[144px] rounded-[10px] border border-line-strong bg-surface p-1 sm:right-auto sm:left-0 sm:w-max shadow-[0_20px_50px_-14px_rgba(0,0,0,0.85)]",
              alignUp
                ? "bottom-[calc(100%+6px)]"
                : "bottom-[calc(100%+6px)] sm:top-[calc(100%+6px)] sm:bottom-auto",
            )}
          >
            <div className="px-2.5 pt-1 pb-1 text-[10.5px] font-medium text-ink-muted">
              {option.label}
            </div>
            {option.options.map((choice) => {
              const active = choice === value;
              return (
                <button
                  key={choice}
                  type="button"
                  onClick={() => {
                    onChange(choice);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[12px] transition-colors",
                    active
                      ? "bg-primary/18 font-medium text-lavender"
                      : "text-ink-secondary hover:bg-white/[0.05] hover:text-ink",
                  )}
                >
                  <span>{choice}</span>
                  {active && <Check className="size-3.5 text-primary" strokeWidth={2.5} />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Inline option chips rendered seamlessly inside the composer bottom toolbar. */
export function WorkflowOptionChips({
  workflow,
  alignUp = false,
}: {
  workflow: WorkflowPreset;
  alignUp?: boolean;
}) {
  const { quickParams, setQuickParam } = useStudioStore();
  const options = workflow.inputOptions ?? [];
  if (options.length === 0) return null;

  return (
    <div className="flex min-w-0 max-w-full flex-wrap rounded-md border border-line bg-white/[0.03]">
      {options.map((opt) => (
        <OptionChip
          key={`${workflow.id}-${opt.key}`}
          option={opt}
          value={quickParams[opt.key] ?? opt.defaultValue}
          alignUp={alignUp}
          onChange={(v) => setQuickParam(opt.key, v)}
        />
      ))}
    </div>
  );
}

/**
 * Top visual asset strip for workflows with optional/required prompt (e.g. Cinema Pipeline).
 * Zero header banners, zero nested cards — just clean filmstrip-like visual frames.
 */
export function WorkflowAssetStrip({
  workflow,
  compact = false,
}: {
  workflow: WorkflowPreset;
  compact?: boolean;
}) {
  const { demoMode, slotValues, setSlotAsset, openMivoPicker } = useStudioStore();
  const slots = workflow.inputSlots ?? [];
  if (slots.length === 0) return null;

  const handleUpload = (slot: WorkflowAssetSlot, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setSlotAsset(slot.key, {
          slotKey: slot.key,
          slotLabel: slot.label,
          mediaKind: slot.mediaKind,
          name: file.name,
          url: reader.result,
          source: "upload",
          meta: `${Math.max(1, Math.round(file.size / 1024))} KB`,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className={cn(compact ? "px-2.5 pt-2.5" : "px-3 pt-3")}>
      <div className={cn("grid gap-2", compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-3")}>
        {slots.map((slot) => (
          <VisualSlotTile
            key={slot.key}
            slot={slot}
            value={slotValues[slot.key]}
            alignUp={compact}
            showPresets={demoMode}
            onPickFromMivo={() =>
              openMivoPicker({
                mode: "slot",
                slotKey: slot.key,
                slotLabel: slot.label,
                mediaKind: slot.mediaKind,
              })
            }
            onSelectPreset={(preset) =>
              setSlotAsset(slot.key, {
                slotKey: slot.key,
                slotLabel: slot.label,
                mediaKind: slot.mediaKind,
                name: preset.label,
                url: preset.url,
                source: "preset",
                presetId: preset.id,
                meta: preset.meta,
              })
            }
            onUpload={(file) => handleUpload(slot, file)}
            onClear={() => setSlotAsset(slot.key, null)}
          />
        ))}
      </div>
    </div>
  );
}

/** Compact popover panel used inside the left sidebar in theater mode. */
export function CompactPrepDrawer({ workflow }: { workflow: WorkflowPreset }) {
  const { quickParams, setQuickParam } = useStudioStore();
  const options = workflow.inputOptions ?? [];

  return (
    <div className="flex flex-col gap-3 pb-3">
      <WorkflowAssetStrip workflow={workflow} compact />
      {options.length > 0 && (
        <div className="flex flex-col gap-2.5 border-t border-line/70 px-3 pt-2.5">
          {options.map((opt) => {
            const cur = quickParams[opt.key] ?? opt.defaultValue;
            return (
              <div key={opt.key} className="flex flex-col gap-1">
                <span className="text-[11px] text-ink-muted">{opt.label}</span>
                <div className="flex flex-wrap gap-1">
                  {opt.options.map((choice) => {
                    const active = cur === choice;
                    return (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => setQuickParam(opt.key, choice)}
                        className={cn(
                          "cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors",
                          active
                            ? "bg-primary text-white"
                            : "bg-white/[0.05] text-ink-secondary hover:text-ink",
                        )}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
