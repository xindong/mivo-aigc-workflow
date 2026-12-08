import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studio-store";
import { Eye, EyeOff, Globe } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";

export function KeysSheet() {
  const { keysOpen, setKeysOpen, demoMode, setDemoMode, providers, updateProvider } =
    useStudioStore();
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [expandedUrl, setExpandedUrl] = useState<Record<string, boolean>>({});

  const configured = providers.filter((p) => p.apiKey.trim().length > 0).length;

  return (
    <Sheet
      open={keysOpen}
      onClose={() => setKeysOpen(false)}
      title="Keys"
      trailing={
        <span className="font-mono text-[11px] text-ink-muted">
          {configured}/{providers.length} 已连接
        </span>
      }
    >
      <div className="px-4 pb-2">
        <button
          type="button"
          onClick={() => setDemoMode(!demoMode)}
          className={cn(
            "relative flex w-full items-center justify-between overflow-hidden rounded-[20px] p-4 text-left transition-colors cursor-pointer",
            demoMode ? "bg-primary-deep text-ink ring-1 ring-primary/40" : "bg-rail text-ink",
          )}
        >
          {demoMode && (
            <span className="halo-glow pointer-events-none absolute -right-10 -bottom-10 size-32 rounded-full opacity-70" />
          )}
          <div className="relative">
            <div className="text-[14px] font-semibold">沙箱预演模式</div>
            <div className={cn("text-[12px]", demoMode ? "text-lavender/80" : "text-ink-muted")}>
              {demoMode ? "不消耗任何额度，随便玩" : "使用你自己的 Key 真实调用"}
            </div>
          </div>
          <span
            className={cn(
              "relative flex h-7 w-12 items-center rounded-full p-1 transition-colors",
              demoMode ? "justify-end bg-mint" : "justify-start bg-white/15",
            )}
          >
            <motion.span
              layout
              transition={{ type: "spring", stiffness: 600, damping: 30 }}
              className="size-5 rounded-full bg-white shadow"
            />
          </span>
        </button>
      </div>

      <div className="flex flex-col gap-2 p-4 pt-2">
        {providers.map((p, i) => {
          const hasKey = p.apiKey.trim().length > 0;
          const showKey = Boolean(revealed[p.id]);
          const showUrl = Boolean(expandedUrl[p.id]) || p.baseUrl.length > 0 || !p.corsDirect;

          return (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 + i * 0.035, type: "spring", stiffness: 300, damping: 26 }}
              className={cn(
                "flex flex-col gap-2 rounded-[18px] border bg-surface p-3.5 transition-colors",
                hasKey ? "border-mint/40" : "border-line",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="relative flex size-2">
                    {hasKey && <span className="orb-ring absolute inset-0 rounded-full bg-mint" />}
                    <span
                      className={cn(
                        "relative size-2 rounded-full transition-colors",
                        hasKey ? "bg-mint" : "bg-line-strong",
                      )}
                    />
                  </span>
                  <span className="truncate text-[13px] font-semibold text-ink">{p.name}</span>
                  <span className="hidden truncate font-mono text-[10px] text-ink-muted sm:inline">
                    {p.envKey}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 font-mono text-[9.5px] leading-none",
                      p.corsDirect ? "bg-mint/12 text-mint" : "bg-rail text-ink-muted",
                    )}
                  >
                    {p.corsDirect ? "CORS" : "PROXY"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpandedUrl((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                    title="自定义 BASE_URL"
                    className="flex size-7 items-center justify-center rounded-full text-ink-muted hover:bg-rail hover:text-ink cursor-pointer"
                  >
                    <Globe className="size-3.5" strokeWidth={1.7} />
                  </button>
                </div>
              </div>

              <div className="relative">
                <Input
                  type={showKey ? "text" : "password"}
                  value={p.apiKey}
                  onChange={(e) => updateProvider(p.id, { apiKey: e.target.value })}
                  placeholder="粘贴你的 API Key"
                  className="pr-9 font-mono text-[11.5px]"
                />
                <button
                  type="button"
                  onClick={() => setRevealed((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                  aria-label={showKey ? "隐藏" : "显示"}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 text-ink-muted hover:text-ink cursor-pointer"
                >
                  {showKey ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </button>
              </div>

              {showUrl && (
                <Input
                  type="url"
                  value={p.baseUrl}
                  onChange={(e) => updateProvider(p.id, { baseUrl: e.target.value })}
                  placeholder={p.defaultBaseUrl}
                  className="bg-rail font-mono text-[11px] focus:bg-surface"
                />
              )}
            </motion.div>
          );
        })}
      </div>
    </Sheet>
  );
}
