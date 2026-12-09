import { AnchoredMenu } from "@/components/ui/anchored-menu";
import type {
  FilledSlotAsset,
  PresetAssetItem,
  WorkflowAssetSlot,
  WorkflowPreset,
} from "@/lib/studio-types";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studio-store";
import { Check, Cloud, ImagePlus, Library, Music2, Pause, Play, Upload, X } from "lucide-react";
import { type ChangeEvent, useEffect, useRef, useState } from "react";

/**
 * 紧凑素材槽：固定尺寸的方块，一张图也只占一小块；多个槽自动换行。
 * 点击方块弹出操作菜单（Mivo 资产库 / 本地上传 / 预制素材 / 移除），不在方块里堆按钮。
 */
export function VisualSlotTile({
  slot,
  value,
  showPresets = true,
  onSelectPreset,
  onPickFromMivo,
  onUpload,
  onClear,
}: {
  slot: WorkflowAssetSlot;
  value?: FilledSlotAsset;
  showPresets?: boolean;
  onSelectPreset: (preset: PresetAssetItem) => void;
  onPickFromMivo: () => void;
  onUpload: (file: File) => void;
  onClear: () => void;
}) {
  const [openPresets, setOpenPresets] = useState(false);
  const [openActions, setOpenActions] = useState(false);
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
  const hasPresets = showPresets && slot.presets.length > 0;
  const Icon = slot.mediaKind === "audio" ? Music2 : ImagePlus;

  const menuItem =
    "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[12.5px] text-ink-secondary transition-colors hover:bg-white/[0.06] hover:text-ink";

  return (
    <div ref={hostRef} className="group relative w-[58px] shrink-0">
      <input
        ref={fileRef}
        type="file"
        accept={slot.mediaKind === "audio" ? "audio/*" : "image/*"}
        onChange={handleFile}
        className="hidden"
      />

      <button
        type="button"
        onClick={() => setOpenActions((v) => !v)}
        aria-expanded={openActions}
        aria-label={value ? `${slot.label}：${value.name}，点击更换` : `添加${slot.label}`}
        title={slot.hint ?? slot.label}
        className={cn(
          "relative block aspect-square w-full cursor-pointer overflow-hidden rounded-[10px] transition-colors",
          value
            ? "bg-stage-3 ring-1 ring-white/12 hover:ring-primary/60"
            : cn(
                "border border-dashed",
                missingRequired
                  ? "border-warn/65 bg-warn/[0.06] hover:bg-warn/[0.1]"
                  : "border-white/18 bg-white/[0.02] hover:border-white/32 hover:bg-white/[0.045]",
              ),
        )}
      >
        {value ? (
          value.mediaKind === "image" ? (
            <>
              <img src={value.url} alt={value.name} className="h-full w-full object-cover" />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
            </>
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1b153a] via-[#131026] to-[#0e1924]">
              <Music2 className="size-4 text-lavender/80" />
            </div>
          )
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-1">
            <Icon className={cn("size-4", missingRequired ? "text-warn" : "text-ink-muted")} />
            <span
              className={cn(
                "line-clamp-2 text-center text-[9.5px] leading-tight font-medium",
                missingRequired ? "text-warn" : "text-ink-secondary",
              )}
            >
              {slot.label}
            </span>
          </div>
        )}

        {value && (
          <span className="pointer-events-none absolute inset-x-1 bottom-0.5 flex items-center gap-1">
            <span className="truncate text-[9px] font-medium text-white/95 drop-shadow">
              {slot.label}
            </span>
            {value.source === "mivo" && (
              <span className="shrink-0 rounded bg-primary/80 px-1 py-px font-mono text-[8.5px] leading-none text-white">
                Mivo
              </span>
            )}
          </span>
        )}

        {!value && slot.required && (
          <span className="absolute top-1 right-1 size-1.5 rounded-full bg-warn" title="必填" />
        )}
      </button>

      {value?.mediaKind === "audio" && (
        <button
          type="button"
          onClick={() => togglePreviewAudio(value.url)}
          aria-label={playingUrl === value.url ? "暂停试听" : "试听音轨"}
          className="absolute top-1 left-1 flex size-5 cursor-pointer items-center justify-center rounded-full bg-primary/85 text-white ring-1 ring-white/25 hover:bg-primary"
        >
          {playingUrl === value.url ? (
            <Pause className="size-3 fill-current" strokeWidth={0} />
          ) : (
            <Play className="ml-0.5 size-3 fill-current" strokeWidth={0} />
          )}
        </button>
      )}

      {value && (
        <button
          type="button"
          onClick={() => {
            audioRef.current?.pause();
            setPlayingUrl(null);
            onClear();
          }}
          aria-label={`移除${slot.label}`}
          className="absolute top-0.5 right-0.5 flex size-4 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white/80 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-danger hover:text-white focus-visible:opacity-100"
        >
          <X className="size-2.5" />
        </button>
      )}

      {/* 操作菜单 */}
      <AnchoredMenu
        anchorRef={hostRef}
        open={openActions}
        onClose={() => setOpenActions(false)}
        width={176}
      >
        <button
          type="button"
          className={menuItem}
          onClick={() => {
            setOpenActions(false);
            onPickFromMivo();
          }}
        >
          <Cloud className="size-3.5 text-lavender" />
          Mivo 资产库
        </button>
        <button
          type="button"
          className={menuItem}
          onClick={() => {
            setOpenActions(false);
            fileRef.current?.click();
          }}
        >
          <Upload className="size-3.5" />
          上传本地文件
        </button>
        {hasPresets && (
          <button
            type="button"
            className={menuItem}
            onClick={() => {
              setOpenActions(false);
              setOpenPresets(true);
            }}
          >
            <Library className="size-3.5" />
            预制素材
          </button>
        )}
      </AnchoredMenu>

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

/** 工作流的素材槽：紧凑方块，一行排不下自动换行；选项/文本参数在输入框外面（见 ParamFields）。 */
export function WorkflowPrepForm({ workflow }: { workflow: WorkflowPreset }) {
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
    <div className="flex flex-wrap gap-2 px-3 pt-3 pb-1">
      {slots.map((slot) => (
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
  );
}
