import type { StudioTask } from "@/lib/studio-types";
import { cn } from "@/lib/utils";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { ParamTable, SectionTitle } from "./ParamTable";

/** 执行日志顶部：本轮任务的整体入参（目标、Prompt、选项、素材槽位）。 */
export function TaskParamsCard({ task }: { task: StudioTask }) {
  const [open, setOpen] = useState(false);
  const paramCount = Object.keys(task.params).length;
  const rows: Array<[string, unknown]> = [
    ["目标", task.targetLabel],
    ["prompt", task.prompt],
    ...Object.entries(task.params).map(([k, v]): [string, unknown] => [k, v]),
    ...task.slotAssets.map((a): [string, unknown] => [
      `素材 · ${a.slotLabel}`,
      `${a.name}（${a.source === "mivo" ? "Mivo 资产库" : a.source === "preset" ? "预设" : "上传"}）${
        a.mivoFileId ? `\nfileId: ${a.mivoFileId}` : ""
      }`,
    ]),
    ["参考图", task.assets.length > 0 ? task.assets.map((a) => a.name).join("、") : undefined],
    ["runId", task.engineRunId],
  ];

  return (
    <div className="mb-4 rounded-[12px] bg-white/[0.035] ring-1 ring-white/[0.09]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left cursor-pointer"
      >
        <span className="flex items-center gap-2">
          <span className="font-mono text-[10px] tracking-[0.18em] text-white/35 uppercase">
            任务参数
          </span>
          <span className="font-mono text-[10px] text-white/30">
            {task.targetLabel}
            {paramCount > 0 ? ` · ${paramCount} 项选项` : ""}
            {task.slotAssets.length > 0 ? ` · ${task.slotAssets.length} 个素材` : ""}
          </span>
        </span>
        <ChevronDown
          className={cn("size-3.5 text-white/45 transition-transform", open && "rotate-180")}
        />
      </button>
      {open && (
        <div className="border-t border-white/[0.07] px-3 py-2.5">
          <SectionTitle>本轮输入</SectionTitle>
          <ParamTable rows={rows} />
        </div>
      )}
    </div>
  );
}
