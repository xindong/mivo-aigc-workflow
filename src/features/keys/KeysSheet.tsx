import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { DEFAULT_MIVO_ORIGIN } from "@/lib/mivo-auth";
import {
  type ConnectionTestResult,
  countConfiguredServices,
  isLlmConfigured,
  isMivoAutoManaged,
  isMivoConfigured,
  testLlmConnection,
} from "@/lib/settings-storage";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studio-store";
import {
  CheckCircle2,
  ChevronDown,
  Cpu,
  Eye,
  EyeOff,
  Layers,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";

function formatShortDate(ms?: number): string {
  if (!ms || !Number.isFinite(ms)) return "";
  return new Date(ms).toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit" });
}

export function KeysSheet() {
  const {
    keysOpen,
    setKeysOpen,
    demoMode,
    setDemoMode,
    mivoConfig,
    mivoAuthState,
    mivoAuthError,
    llmConfig,
    connectMivo,
    cancelMivoConnect,
    renewMivoCredential,
    disconnectMivo,
    updateMivoConfig,
    updateLlmConfig,
  } = useStudioStore();

  const [showLlmKey, setShowLlmKey] = useState(false);
  const [showAdvancedMivo, setShowAdvancedMivo] = useState(false);
  const [showManualKey, setShowManualKey] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [renewNotice, setRenewNotice] = useState<string | null>(null);

  const [llmTesting, setLlmTesting] = useState(false);
  const [llmTest, setLlmTest] = useState<ConnectionTestResult | null>(null);

  const mivoReady = isMivoConfigured(mivoConfig);
  const mivoAuto = isMivoAutoManaged(mivoConfig);
  const mivoConnecting = mivoAuthState === "connecting";
  const llmReady = isLlmConfigured(llmConfig);
  const configuredCount = countConfiguredServices({ mivo: mivoConfig, llm: llmConfig });

  const handleRenew = async () => {
    setRenewing(true);
    setRenewNotice(null);
    try {
      await renewMivoCredential();
      setRenewNotice("凭证已续签");
    } finally {
      setRenewing(false);
    }
  };

  const handleTestLlm = async () => {
    setLlmTesting(true);
    setLlmTest(null);
    try {
      const res = await testLlmConnection(llmConfig);
      setLlmTest(res);
    } finally {
      setLlmTesting(false);
    }
  };

  const keyPrefix = mivoConfig.apiKey ? `${mivoConfig.apiKey.slice(0, 10)}…` : "";

  return (
    <Sheet
      open={keysOpen}
      onClose={() => setKeysOpen(false)}
      title="连接与密钥"
      trailing={
        <span className="font-mono text-[11px] text-ink-muted">{configuredCount}/2 已就绪</span>
      }
    >
      <div className="flex flex-col gap-3 p-4 pt-1">
        {/* Sandbox / Live mode switch */}
        <button
          type="button"
          onClick={() => setDemoMode(!demoMode)}
          className={cn(
            "relative flex w-full cursor-pointer items-center justify-between overflow-hidden rounded-[14px] border p-3.5 text-left transition-colors",
            demoMode
              ? "border-primary/40 bg-primary-deep/90 text-ink"
              : "border-mint/35 bg-mint/[0.08] text-ink",
          )}
        >
          <div className="min-w-0 pr-3">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold">
              <span>{demoMode ? "测试预演模式" : "真实直连模式"}</span>
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 font-mono text-[9.5px] leading-none",
                  demoMode ? "bg-primary/25 text-lavender" : "bg-mint/20 text-mint",
                )}
              >
                {demoMode ? "SANDBOX" : "LIVE"}
              </span>
            </div>
            <div className="mt-0.5 text-[11.5px] text-ink-secondary">
              {demoMode
                ? "本地演示 10 套工作流与 16 项能力，不发起远端请求"
                : "直连 Mivo 能力与自定义 LLM 执行真实工作流"}
            </div>
          </div>
          <span
            className={cn(
              "relative flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors",
              demoMode ? "justify-start bg-white/15" : "justify-end bg-mint",
            )}
          >
            <motion.span
              layout
              transition={{ type: "spring", stiffness: 520, damping: 32 }}
              className="size-5 rounded-full bg-white shadow"
            />
          </span>
        </button>

        {/* Card 1: One-click Mivo Platform Connection */}
        <div
          className={cn(
            "flex flex-col gap-2.5 rounded-[14px] border bg-surface p-3.5 transition-colors",
            mivoReady ? "border-mint/40" : "border-line",
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-lavender">
                <Layers className="size-4" strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[13.5px] font-semibold text-ink">
                    Mivo Ability 平台
                  </span>
                  <span
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      mivoReady ? "bg-mint" : mivoConnecting ? "bg-primary" : "bg-line-strong",
                    )}
                  />
                </div>
                <div className="truncate text-[11px] text-ink-muted">
                  {mivoReady
                    ? mivoAuto
                      ? `已连接 · 自动续签${mivoConfig.key?.expiresAt ? ` · 有效至 ${formatShortDate(mivoConfig.key.expiresAt)}` : ""}`
                      : `已连接（手动 Key · ${keyPrefix}）`
                    : "一键授权并自动续签 · 16 项能力与资产库"}
                </div>
              </div>
            </div>

            {mivoConnecting ? (
              <button
                type="button"
                onClick={cancelMivoConnect}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-rail px-3 text-[12px] font-medium text-ink-secondary transition-colors hover:text-ink"
              >
                <Loader2 className="size-3.5 animate-spin text-primary" />
                <span>取消</span>
              </button>
            ) : mivoReady ? (
              <div className="flex shrink-0 items-center gap-1">
                {mivoAuto && (
                  <button
                    type="button"
                    disabled={renewing}
                    onClick={() => void handleRenew()}
                    title="立即续签凭证"
                    className="flex size-8 cursor-pointer items-center justify-center rounded-lg border border-line-strong bg-rail text-ink-secondary transition-colors hover:text-ink disabled:opacity-45"
                  >
                    <RefreshCw className={cn("size-3.5", renewing && "animate-spin")} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void disconnectMivo()}
                  title="断开 Mivo 连接"
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-line-strong bg-rail px-2.5 text-[11.5px] font-medium text-ink-secondary transition-colors hover:border-danger/40 hover:bg-danger/10 hover:text-danger"
                >
                  <LogOut className="size-3.5" />
                  <span>断开</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void connectMivo()}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-primary-strong active:bg-primary-deep"
              >
                <Link2 className="size-3.5" />
                <span>连接 Mivo</span>
              </button>
            )}
          </div>

          {mivoConnecting && (
            <div className="rounded-lg bg-primary/10 px-3 py-2 text-[11.5px] text-lavender">
              请在弹出的 Mivo 页面完成登录，成功后将自动写入凭证并开启后台续签…
            </div>
          )}

          {renewNotice && !mivoAuthError && (
            <div className="flex items-center gap-1.5 rounded-lg bg-mint/10 px-2.5 py-1.5 font-mono text-[11px] text-mint">
              <CheckCircle2 className="size-3.5 shrink-0" />
              <span>{renewNotice}</span>
            </div>
          )}

          {mivoAuthError && (
            <div className="flex items-start gap-1.5 rounded-lg bg-danger/10 px-2.5 py-2 text-[11.5px] text-danger">
              <XCircle className="mt-0.5 size-3.5 shrink-0" />
              <span className="min-w-0 break-all leading-relaxed">{mivoAuthError}</span>
            </div>
          )}

          {/* Collapsible advanced / manual override (hidden by default to keep one-click UX clean) */}
          <div className="border-t border-line/60 pt-2">
            <button
              type="button"
              onClick={() => setShowAdvancedMivo((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between text-[11px] text-ink-muted transition-colors hover:text-ink-secondary"
            >
              <span>高级选项（切换服务地址 / 手动 Key）</span>
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform duration-150",
                  showAdvancedMivo && "rotate-180",
                )}
              />
            </button>

            {showAdvancedMivo && (
              <div className="mt-2.5 flex flex-col gap-2">
                <div className="flex flex-col gap-1">
                  <label htmlFor="mivo-origin" className="font-mono text-[10px] text-ink-muted">
                    MIVO_ORIGIN（默认 {DEFAULT_MIVO_ORIGIN}）
                  </label>
                  <Input
                    id="mivo-origin"
                    type="url"
                    value={mivoConfig.origin}
                    onChange={(e) => updateMivoConfig({ origin: e.target.value })}
                    placeholder={DEFAULT_MIVO_ORIGIN}
                    className="h-8 rounded-lg bg-rail font-mono text-[11px] focus:bg-surface"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="mivo-manual-key" className="font-mono text-[10px] text-ink-muted">
                    手动 MIVO_API_KEY（可选，留空走一键自动续签）
                  </label>
                  <div className="relative">
                    <Input
                      id="mivo-manual-key"
                      type={showManualKey ? "text" : "password"}
                      value={mivoAuto ? "" : mivoConfig.apiKey}
                      onChange={(e) =>
                        updateMivoConfig({
                          apiKey: e.target.value,
                          ticket: undefined,
                          key: undefined,
                        })
                      }
                      placeholder={mivoAuto ? "当前由一键登录自动管理与续签" : "mivo_xxxxxxxx"}
                      className="h-8 rounded-lg bg-rail pr-8 font-mono text-[11px] focus:bg-surface"
                    />
                    <button
                      type="button"
                      onClick={() => setShowManualKey((v) => !v)}
                      aria-label={showManualKey ? "隐藏" : "显示"}
                      className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-1 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      {showManualKey ? (
                        <EyeOff className="size-3.5" />
                      ) : (
                        <Eye className="size-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Card 2: User-Configured OpenAI-Compatible LLM */}
        <div
          className={cn(
            "flex flex-col gap-2.5 rounded-[14px] border bg-surface p-3.5 transition-colors",
            llmReady ? "border-mint/40" : "border-line",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-aqua/15 text-aqua">
                <Cpu className="size-3.5" strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[13px] font-semibold text-ink">
                    LLM 推理模型（自定义）
                  </span>
                  <span
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      llmReady ? "bg-mint" : "bg-line-strong",
                    )}
                  />
                </div>
                <div className="truncate font-mono text-[10px] text-ink-muted">
                  OpenAI 兼容 · 驱动工作流策划节点与智能路由拼参
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={llmTesting || !llmReady}
              onClick={() => void handleTestLlm()}
              className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-line-strong bg-rail px-2.5 text-[11px] font-medium text-ink-secondary transition-colors hover:text-ink disabled:opacity-45"
            >
              {llmTesting && <Loader2 className="size-3 animate-spin" />}
              <span>测试连接</span>
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="llm-base-url" className="font-mono text-[10.5px] text-ink-muted">
                LLM_BASE_URL
              </label>
              <Input
                id="llm-base-url"
                type="url"
                value={llmConfig.baseUrl}
                onChange={(e) => {
                  setLlmTest(null);
                  updateLlmConfig({ baseUrl: e.target.value });
                }}
                placeholder="https://api.openai.com/v1"
                className="h-9 rounded-lg bg-rail font-mono text-[11.5px] focus:bg-surface"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="llm-api-key" className="font-mono text-[10.5px] text-ink-muted">
                LLM_API_KEY
              </label>
              <div className="relative">
                <Input
                  id="llm-api-key"
                  type={showLlmKey ? "text" : "password"}
                  value={llmConfig.apiKey}
                  onChange={(e) => {
                    setLlmTest(null);
                    updateLlmConfig({ apiKey: e.target.value });
                  }}
                  placeholder="sk-xxxxxxxxxxxxxxxx"
                  className="h-9 rounded-lg bg-rail pr-9 font-mono text-[11.5px] focus:bg-surface"
                />
                <button
                  type="button"
                  onClick={() => setShowLlmKey((v) => !v)}
                  aria-label={showLlmKey ? "隐藏" : "显示"}
                  className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded p-1 text-ink-muted hover:text-ink"
                >
                  {showLlmKey ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="llm-model-id" className="font-mono text-[10.5px] text-ink-muted">
                MODEL_ID
              </label>
              <Input
                id="llm-model-id"
                type="text"
                value={llmConfig.modelId}
                onChange={(e) => {
                  setLlmTest(null);
                  updateLlmConfig({ modelId: e.target.value });
                }}
                placeholder="gpt-4.1-mini / gemini-2.5-flash / deepseek-chat"
                className="h-9 rounded-lg bg-rail font-mono text-[11.5px] focus:bg-surface"
              />
            </div>
          </div>

          {llmTest && (
            <div
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px]",
                llmTest.ok ? "bg-mint/10 text-mint" : "bg-danger/10 text-danger",
              )}
            >
              {llmTest.ok ? (
                <CheckCircle2 className="size-3.5 shrink-0" />
              ) : (
                <XCircle className="size-3.5 shrink-0" />
              )}
              <span className="min-w-0 break-all">{llmTest.message}</span>
            </div>
          )}
        </div>

        {/* Persistence note */}
        <div className="flex items-start gap-2 rounded-[12px] border border-line bg-rail/50 px-3 py-2.5 text-[11.5px] leading-relaxed text-ink-muted">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-mint" />
          <span>
            Mivo 授权票据与自定义 LLM 配置均持久化在本地浏览器{" "}
            <code className="font-mono text-ink-secondary">localStorage</code>
            ，Mivo 凭证临期时自动静默续签。
          </span>
        </div>
      </div>
    </Sheet>
  );
}
