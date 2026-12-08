import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import {
  type MivoAssetProviderFilter,
  type MivoLibraryItem,
  fetchMivoAssetLibrary,
  formatBytes,
  resolveMivoAssetForUse,
} from "@/lib/mivo-library";
import { isMivoConfigured } from "@/lib/settings-storage";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studio-store";
import {
  AlertCircle,
  Cloud,
  Image as ImageIcon,
  Link2,
  Loader2,
  Music2,
  RefreshCw,
  Search,
  Star,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const PAGE_SIZE = 30;

export function MivoAssetPickerSheet() {
  const {
    mivoPickerRequest,
    closeMivoPicker,
    mivoConfig,
    mivoAuthState,
    mivoAuthError,
    connectMivo,
    applyMivoGrant,
    setSlotAsset,
    addAttachment,
  } = useStudioStore();

  const open = Boolean(mivoPickerRequest);
  const configured = isMivoConfigured(mivoConfig);
  const fileType = mivoPickerRequest?.mediaKind === "audio" ? "audio" : "image";

  const [provider, setProvider] = useState<MivoAssetProviderFilter>("all");
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [items, setItems] = useState<MivoLibraryItem[]>([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const loadPage = useCallback(
    async (nextOffset: number, append: boolean) => {
      if (!configured || !open) return;
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;

      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const page = await fetchMivoAssetLibrary(
          mivoConfig,
          {
            fileType,
            provider,
            isFavorite: favoriteOnly,
            limit: PAGE_SIZE,
            offset: nextOffset,
          },
          { signal: ac.signal, onGrantRenewed: applyMivoGrant },
        );
        if (ac.signal.aborted) return;
        setItems((prev) => {
          if (!append) return page.items;
          const seen = new Set(prev.map((i) => i.fileId));
          return [...prev, ...page.items.filter((i) => !seen.has(i.fileId))];
        });
        setOffset(nextOffset + page.items.length);
        setHasMore(page.hasMore);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (abortRef.current === ac) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [configured, open, mivoConfig, fileType, provider, favoriteOnly, applyMivoGrant],
  );

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      return;
    }
    if (!configured) {
      setItems([]);
      setError(null);
      return;
    }
    void loadPage(0, false);
    return () => {
      abortRef.current?.abort();
    };
  }, [open, configured, loadPage]);

  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.name.toLowerCase().includes(q) ||
        it.fileId.toLowerCase().includes(q) ||
        (it.projectName?.toLowerCase().includes(q) ?? false) ||
        it.dateGroup.includes(q),
    );
  }, [items, searchText]);

  const grouped = useMemo(() => {
    const map = new Map<string, MivoLibraryItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.dateGroup) ?? [];
      list.push(item);
      map.set(item.dateGroup, list);
    }
    return [...map.entries()];
  }, [filteredItems]);

  const handleSelect = async (item: MivoLibraryItem) => {
    if (!mivoPickerRequest || selectingId) return;
    setSelectingId(item.fileId);
    try {
      const { url, fileId } = await resolveMivoAssetForUse(mivoConfig, item, applyMivoGrant);
      const metaParts = [
        item.source === "upload" ? "Mivo 上传" : "Mivo 生成",
        formatBytes(item.size),
      ].filter(Boolean);

      if (mivoPickerRequest.mode === "slot") {
        setSlotAsset(mivoPickerRequest.slotKey, {
          slotKey: mivoPickerRequest.slotKey,
          slotLabel: mivoPickerRequest.slotLabel,
          mediaKind: mivoPickerRequest.mediaKind,
          name: item.name,
          url,
          source: "mivo",
          mivoFileId: fileId,
          meta: metaParts.join(" · "),
        });
      } else {
        addAttachment({
          id: crypto.randomUUID(),
          name: item.name,
          previewUrl: url,
          source: "mivo",
          mivoFileId: fileId,
        });
      }
      closeMivoPicker();
    } catch (err) {
      setError(err instanceof Error ? err.message : "选取 Mivo 素材失败");
    } finally {
      setSelectingId(null);
    }
  };

  const subtitle =
    mivoPickerRequest?.mode === "slot" ? `填充「${mivoPickerRequest.slotLabel}」` : "添加为参考图";

  return (
    <Sheet
      open={open}
      onClose={closeMivoPicker}
      title="Mivo 资产库"
      maxWidthClass="max-w-[540px]"
      trailing={<span className="truncate font-mono text-[11px] text-ink-muted">{subtitle}</span>}
    >
      {!configured ? (
        <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-lavender ring-1 ring-primary/30">
            <Cloud className="size-5" strokeWidth={1.8} />
          </span>
          <div className="text-[14px] font-semibold text-ink">连接你的 Mivo 账号</div>
          <p className="max-w-[300px] text-[12px] leading-relaxed text-ink-muted">
            一键登录后自动同步凭证并支持静默续签，即可直接浏览并选用 Mivo
            资产库里的历史作品与上传素材。
          </p>
          <button
            type="button"
            disabled={mivoAuthState === "connecting"}
            onClick={() => void connectMivo()}
            className="mt-1 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-4 text-[12px] font-semibold text-white transition-colors hover:bg-primary-strong disabled:opacity-60"
          >
            {mivoAuthState === "connecting" ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Link2 className="size-3.5" />
            )}
            <span>{mivoAuthState === "connecting" ? "等待 Mivo 登录…" : "连接 Mivo"}</span>
          </button>
          {mivoAuthError && (
            <p className="max-w-[320px] text-[11.5px] text-danger">{mivoAuthError}</p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3 px-4 pb-5">
          {/* Filter & Search Toolbar */}
          <div className="sticky top-0 z-10 flex flex-col gap-2 bg-canvas/95 pt-1 pb-2 backdrop-blur-md">
            <div className="flex items-center gap-1.5">
              <Segmented
                layoutId="mivo-library-provider"
                value={provider}
                onChange={setProvider}
                className="flex-1"
                options={[
                  { value: "all", label: "全部" },
                  { value: "generate", label: "AI 生成" },
                  { value: "upload", label: "我上传的" },
                ]}
              />

              <button
                type="button"
                onClick={() => setFavoriteOnly((v) => !v)}
                title="仅显示收藏"
                className={cn(
                  "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[11.5px] font-medium transition-colors",
                  favoriteOnly
                    ? "border-sun/45 bg-sun/15 text-sun"
                    : "border-line bg-surface text-ink-secondary hover:text-ink",
                )}
              >
                <Star className={cn("size-3.5", favoriteOnly && "fill-current")} />
                <span>收藏</span>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => void loadPage(0, false)}
                title="刷新资产库"
                className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-ink-secondary transition-colors hover:text-ink disabled:opacity-45"
              >
                <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-muted" />
              <Input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="按文件名、项目名或日期筛选当前列表…"
                className="h-8 rounded-lg bg-rail pl-8 text-[12px] focus:bg-surface"
              />
            </div>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="flex items-start justify-between gap-2 rounded-xl border border-danger/35 bg-danger/10 p-3 text-[12px] text-danger">
              <div className="flex min-w-0 items-start gap-2">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span className="min-w-0 break-all leading-relaxed">{error}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadPage(0, false)}
                className="shrink-0 cursor-pointer rounded-md bg-danger/20 px-2 py-1 text-[11px] font-medium text-white hover:bg-danger/30"
              >
                重试
              </button>
            </div>
          )}

          {/* Initial Loading Skeletons */}
          {loading && items.length === 0 ? (
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 9 }, (_, i) => (
                <div
                  key={`sk-${i.toString()}`}
                  className="aspect-square animate-pulse rounded-lg bg-surface ring-1 ring-line"
                />
              ))}
            </div>
          ) : grouped.length === 0 && !loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-14 text-center text-ink-muted">
              {fileType === "audio" ? (
                <Music2 className="size-7 opacity-45" />
              ) : (
                <ImageIcon className="size-7 opacity-45" />
              )}
              <div className="text-[12.5px] text-ink-secondary">
                {searchText.trim() ? "没有匹配的资产" : "当前筛选下暂无 Mivo 资产"}
              </div>
              <div className="text-[11px] text-ink-muted">
                可切换「全部 / AI 生成 / 我上传的」或取消「收藏」筛选
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {grouped.map(([dateLabel, groupItems]) => (
                <section key={dateLabel} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="font-mono text-[10.5px] font-medium text-ink-muted">
                      {dateLabel}
                    </span>
                    <span className="font-mono text-[10px] text-ink-muted/70">
                      {groupItems.length} 项
                    </span>
                  </div>

                  {fileType === "image" ? (
                    <div className="grid grid-cols-3 gap-2">
                      {groupItems.map((item) => {
                        const busy = selectingId === item.fileId;
                        return (
                          <button
                            key={item.fileId}
                            type="button"
                            disabled={Boolean(selectingId)}
                            onClick={() => void handleSelect(item)}
                            title={`${item.name} (${item.createTime})`}
                            className="group relative aspect-square cursor-pointer overflow-hidden rounded-[10px] bg-stage-3 text-left ring-1 ring-white/10 transition-[box-shadow,border-color] hover:ring-primary/80 disabled:opacity-60"
                          >
                            {item.thumbUrl ? (
                              <img
                                src={item.thumbUrl}
                                alt={item.name}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-rail px-2 text-center text-ink-muted">
                                <ImageIcon className="size-4 opacity-50" />
                                <span className="line-clamp-2 font-mono text-[9.5px]">
                                  {item.name}
                                </span>
                              </div>
                            )}

                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 opacity-90" />

                            <div className="absolute top-1.5 right-1.5 left-1.5 flex items-center justify-between gap-1">
                              <span
                                className={cn(
                                  "rounded px-1.5 py-0.5 text-[9px] font-medium backdrop-blur-sm",
                                  item.source === "upload"
                                    ? "bg-black/60 text-white/85"
                                    : "bg-primary/70 text-white",
                                )}
                              >
                                {item.source === "upload" ? "上传" : "生成"}
                              </span>
                              {item.isFavorite && (
                                <Star className="size-3 fill-sun text-sun drop-shadow" />
                              )}
                            </div>

                            <div className="absolute inset-x-1.5 bottom-1.5 flex items-end justify-between gap-1">
                              <span className="min-w-0 truncate text-[10.5px] font-medium text-white drop-shadow">
                                {item.name}
                              </span>
                            </div>

                            {busy && (
                              <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-[2px]">
                                <Loader2 className="size-5 animate-spin text-white" />
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {groupItems.map((item) => {
                        const busy = selectingId === item.fileId;
                        return (
                          <button
                            key={item.fileId}
                            type="button"
                            disabled={Boolean(selectingId)}
                            onClick={() => void handleSelect(item)}
                            className="flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-lg border border-line bg-surface px-3 py-2 text-left transition-colors hover:border-primary/60 hover:bg-rail disabled:opacity-60"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-aqua/15 text-aqua">
                                {busy ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Music2 className="size-3.5" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="truncate text-[12.5px] font-medium text-ink">
                                  {item.name}
                                </div>
                                <div className="truncate font-mono text-[10px] text-ink-muted">
                                  {[item.createTime, formatBytes(item.size)]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </div>
                              </div>
                            </div>
                            <span className="shrink-0 rounded bg-rail px-1.5 py-0.5 text-[10px] text-ink-secondary">
                              {item.source === "upload" ? "上传" : "生成"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              ))}

              {hasMore && (
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void loadPage(offset, true)}
                  className="mx-auto inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-4 text-[12px] font-medium text-ink-secondary transition-colors hover:text-ink disabled:opacity-50"
                >
                  {loadingMore && <Loader2 className="size-3.5 animate-spin" />}
                  <span>{loadingMore ? "加载中…" : "加载更多资产"}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
