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
import {
  type ChangeEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

/** 把 [items] 均衡切成若干行：每行最多 max 个，且每行内的元素总是占满整行宽度。 */
function balancedRows<T>(items: T[], max = 3): T[][] {
  if (items.length === 0) return [];
  const rowCount = Math.ceil(items.length / max);
  const base = Math.floor(items.length / rowCount);
  const extra = items.length % rowCount;
  const rows: T[][] = [];
  let cursor = 0;
  for (let i = 0; i < rowCount; i += 1) {
    const size = base + (i < extra ? 1 : 0);
    rows.push(items.slice(cursor, cursor + size));
    cursor += size;
  }
  return rows;
}

/**
 * 锚定在触发元素旁的浮层（portal + fixed）：优先向上弹出，空间不足自动向下，
 * 不会被带 overflow 的父容器裁切。
 */
function AnchoredMenu({
  anchorRef,
  open,
  onClose,
  width,
  matchWidth = false,
  minWidth = 0,
  children,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  width?: number;
  matchWidth?: boolean;
  minWidth?: number;
  children: ReactNode;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{
    left: number;
    width?: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const r = anchorRef.current?.getBoundingClientRect();
      if (!r) return;
      const above = r.top - 12;
      const below = window.innerHeight - r.bottom - 12;
      const up = above >= 200 || above >= below;
      const w = matchWidth ? Math.max(r.width, minWidth) : width;
      const left = Math.max(8, Math.min(r.left, window.innerWidth - (w ?? 0) - 8));
      setPos({
        left,
        width: w,
        maxHeight: Math.max(120, Math.min(up ? above : below, 360)),
        ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
      });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, anchorRef, matchWidth, minWidth, width]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || anchorRef.current?.contains(t)) return;
      onClose();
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
  }, [open, onClose, anchorRef]);

  return createPortal(
    <AnimatePresence>
      {open && pos && (
        <motion.div
          ref={menuRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          style={{
            position: "fixed",
            left: pos.left,
            width: pos.width,
            top: pos.top,
            bottom: pos.bottom,
            maxHeight: pos.maxHeight,
          }}
          className="thin-scroll z-[80] overflow-y-auto rounded-[12px] border border-line-strong bg-surface p-1.5 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.88)]"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/**
 * Visual-first asset tile: image/audio takes center stage with clean scrims;
 * no nested mini-cards or cluttered icon rows.
 */
export function VisualSlotTile({
  slot,
  value,
  tall = false,
  showPresets = true,
  onSelectPreset,
  onPickFromMivo,
  onUpload,
  onClear,
}: {
  slot: WorkflowAssetSlot;
  value?: FilledSlotAsset;
  tall?: boolean;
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
  const hostRef = useRef<HTMLDivElement>(null);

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
  const tileHeight = tall ? "h-[152px]" : "h-[108px]";

  return (
    <div ref={hostRef} className="@container relative">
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

          {/* Bottom: asset name + icon-only swap actions */}
          <div className="absolute inset-x-1.5 bottom-1.5 flex flex-col gap-1">
            <span className="truncate px-0.5 text-[10.5px] font-medium text-white/90 drop-shadow-sm">
              {value.name}
            </span>
            <div className="flex items-center justify-end gap-1">
              <button
                type="button"
                onClick={onPickFromMivo}
                title="从 Mivo 资产库更换"
                aria-label="从 Mivo 资产库更换"
                className="inline-flex h-5 cursor-pointer items-center gap-0.5 rounded-full bg-black/65 px-1.5 text-[10px] font-medium text-lavender transition-colors hover:bg-primary hover:text-white"
              >
                <Cloud className="size-2.5" />
                <span className="hidden @[150px]:inline">Mivo</span>
              </button>
              {showPresets && slot.presets.length > 0 && (
                <button
                  type="button"
                  onClick={() => setOpenPresets((v) => !v)}
                  title="更换预制素材"
                  aria-label="更换预制素材"
                  className={cn(
                    "inline-flex h-5 cursor-pointer items-center gap-0.5 rounded-full px-1.5 text-[10px] font-medium transition-colors",
                    openPresets
                      ? "bg-primary text-white"
                      : "bg-black/60 text-white/85 hover:bg-primary hover:text-white",
                  )}
                >
                  <Library className="size-2.5" />
                  <span className="hidden @[150px]:inline">预制</span>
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
              <span>Mivo</span>
              <span className="hidden @[170px]:inline">资产库</span>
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
                <span className="hidden @[150px]:inline">预制</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Preset library popover */}
      <AnchoredMenu
        anchorRef={hostRef}
        open={openPresets}
        onClose={() => setOpenPresets(false)}
        width={264}
      >
        <div>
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
        </div>
      </AnchoredMenu>
    </div>
  );
}

/** 下拉选项字段：标题在上，下拉框在下，占满所在列宽度；浮层优先向上弹出。 */
function OptionField({
  option,
  value,
  onChange,
}: {
  option: WorkflowOptionDef;
  value: string;
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="truncate px-0.5 text-[11px] font-medium text-ink-muted">{option.label}</span>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        title={`${option.label}：${value}`}
        className={cn(
          "flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] border px-3 text-[12.5px] transition-colors",
          open
            ? "border-primary/70 bg-primary/10 text-ink"
            : "border-line-strong bg-white/[0.03] text-ink hover:border-white/30 hover:bg-white/[0.06]",
        )}
      >
        <span className="truncate font-medium">{value}</span>
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-ink-muted transition-transform duration-200",
            open && "rotate-180 text-lavender",
          )}
        />
      </button>
      <AnchoredMenu
        anchorRef={btnRef}
        open={open}
        onClose={() => setOpen(false)}
        matchWidth
        minWidth={144}
      >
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
                "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[12.5px] transition-colors",
                active
                  ? "bg-primary/18 font-medium text-lavender"
                  : "text-ink-secondary hover:bg-white/[0.06] hover:text-ink",
              )}
            >
              <span className="truncate">{choice}</span>
              {active && <Check className="size-3.5 shrink-0 text-primary" strokeWidth={2.5} />}
            </button>
          );
        })}
      </AnchoredMenu>
    </div>
  );
}

/** 底部栏用的紧凑下拉：「标签 值 ▾」，点击弹出选项菜单（自动判断向上/向下）。 */
export function InlineParamSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="min-w-0">
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        title={`${label}：${value}`}
        className={cn(
          "inline-flex h-7 max-w-full cursor-pointer items-center gap-1.5 rounded-md border px-2 text-[11px] transition-colors",
          open
            ? "border-primary/60 bg-primary/15 text-lavender"
            : "border-line-strong bg-white/[0.03] text-ink-secondary hover:bg-white/[0.07] hover:text-ink",
        )}
      >
        <span className="shrink-0 text-ink-muted">{label}</span>
        <span className="truncate font-mono font-medium text-ink">{value}</span>
        <ChevronDown
          className={cn("size-3 shrink-0 opacity-60 transition-transform", open && "rotate-180")}
        />
      </button>
      <AnchoredMenu
        anchorRef={btnRef}
        open={open}
        onClose={() => setOpen(false)}
        matchWidth
        minWidth={120}
      >
        <div className="px-2.5 pt-0.5 pb-1 text-[10.5px] font-medium text-ink-muted">{label}</div>
        {options.map((choice) => {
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
                "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left font-mono text-[12px] transition-colors",
                active
                  ? "bg-primary/18 font-medium text-lavender"
                  : "text-ink-secondary hover:bg-white/[0.06] hover:text-ink",
              )}
            >
              <span>{choice}</span>
              {active && <Check className="size-3.5 shrink-0 text-primary" strokeWidth={2.5} />}
            </button>
          );
        })}
      </AnchoredMenu>
    </div>
  );
}

/**
 * 工作流的「素材 + 选项」常驻表单：素材插槽在上、下拉选项在下；
 * 每行最多 3 个，且每行都会占满整行宽度。首页与任务页共用。
 */
export function WorkflowPrepForm({ workflow }: { workflow: WorkflowPreset }) {
  const { demoMode, slotValues, quickParams, setSlotAsset, setQuickParam, openMivoPicker } =
    useStudioStore();
  const slots = workflow.inputSlots ?? [];
  const options = workflow.inputOptions ?? [];
  if (slots.length === 0 && options.length === 0) return null;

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

  const gridFor = (n: number) => ({ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` });

  return (
    <div className="flex flex-col gap-3 px-3 pt-3 pb-1">
      {slots.length > 0 && (
        <div className="flex flex-col gap-2">
          {balancedRows(slots).map((row) => (
            <div
              key={row.map((x) => x.key).join("|")}
              className="grid gap-2"
              style={gridFor(row.length)}
            >
              {row.map((slot) => (
                <VisualSlotTile
                  key={slot.key}
                  slot={slot}
                  value={slotValues[slot.key]}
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
          ))}
        </div>
      )}

      {options.length > 0 && (
        <div className="flex flex-col gap-2.5">
          {balancedRows(options).map((row) => (
            <div
              key={row.map((x) => x.key).join("|")}
              className="grid gap-2.5"
              style={gridFor(row.length)}
            >
              {row.map((opt) => (
                <OptionField
                  key={`${workflow.id}-${opt.key}`}
                  option={opt}
                  value={quickParams[opt.key] ?? opt.defaultValue}
                  onChange={(v) => setQuickParam(opt.key, v)}
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
