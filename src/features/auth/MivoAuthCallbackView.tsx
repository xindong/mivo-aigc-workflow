import { completeMivoAuthCallback } from "@/lib/mivo-auth";
import { useStudioStore } from "@/store/studio-store";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useEffect, useState } from "react";

export function MivoAuthCallbackView({ onDone }: { onDone: () => void }) {
  const applyMivoGrant = useStudioStore((s) => s.applyMivoGrant);
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("正在完成 Mivo 授权并签发自动续签凭证…");

  useEffect(() => {
    let cancelled = false;
    void completeMivoAuthCallback().then((outcome) => {
      if (cancelled) return;
      if (outcome.ok) {
        applyMivoGrant(outcome.grant);
        setStatus("success");
        setMessage("Mivo 已连接并开启自动续签，正在返回工作台…");
        window.setTimeout(() => {
          const isPopup =
            (window.opener && !window.opener.closed) || window.name === "mivo-oneclick-auth";
          if (isPopup) {
            window.close();
          }
          window.history.replaceState({}, "", "/");
          onDone();
        }, 500);
      } else {
        setStatus("error");
        setMessage(outcome.message);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [applyMivoGrant, onDone]);

  return (
    <div className="flex h-dvh w-screen items-center justify-center bg-canvas px-5 text-ink">
      <div className="flex w-full max-w-[380px] flex-col items-center gap-3 rounded-[18px] border border-line bg-surface p-6 text-center shadow-2xl">
        {status === "loading" && (
          <span className="flex size-11 items-center justify-center rounded-xl bg-primary/15 text-lavender">
            <Loader2 className="size-5 animate-spin" />
          </span>
        )}
        {status === "success" && (
          <span className="flex size-11 items-center justify-center rounded-xl bg-mint/15 text-mint">
            <CheckCircle2 className="size-5" />
          </span>
        )}
        {status === "error" && (
          <span className="flex size-11 items-center justify-center rounded-xl bg-danger/15 text-danger">
            <XCircle className="size-5" />
          </span>
        )}

        <div className="text-[15px] font-semibold">
          {status === "loading"
            ? "连接 Mivo 中"
            : status === "success"
              ? "Mivo 连接成功"
              : "Mivo 连接未完成"}
        </div>
        <p className="text-[12.5px] leading-relaxed text-ink-secondary">{message}</p>

        {status !== "loading" && (
          <button
            type="button"
            onClick={() => {
              const isPopup =
                (window.opener && !window.opener.closed) || window.name === "mivo-oneclick-auth";
              if (isPopup) {
                window.close();
              }
              window.history.replaceState({}, "", "/");
              onDone();
            }}
            className="mt-1 inline-flex h-8 cursor-pointer items-center justify-center rounded-lg bg-primary px-4 text-[12px] font-semibold text-white transition-colors hover:bg-primary-strong"
          >
            返回 Mivo Workflow
          </button>
        )}
      </div>
    </div>
  );
}
