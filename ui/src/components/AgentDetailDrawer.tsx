import { X, Check, ShieldAlert } from "lucide-react";
import type { TaskNode } from "../types/vesper";

interface AgentDetailDrawerProps {
  task: TaskNode | null;
  logs: string[];
  busy: boolean;
  onClose: () => void;
  onApprove: (taskId: string, approved: boolean) => void;
}

export function AgentDetailDrawer({
  task,
  logs,
  busy,
  onClose,
  onApprove,
}: AgentDetailDrawerProps) {
  if (!task) return null;

  const awaitingApproval =
    task.status === "Blocked" &&
    task.block_reason?.type === "AwaitingApproval";

  return (
    <div className="w-80 shrink-0 border-l border-[#222736] bg-[#151822] flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#222736]">
        <div className="min-w-0">
          <div className="text-[11px] font-mono text-[#7D8597]">{task.id}</div>
          <div className="text-xs font-medium text-[#E8EAED] truncate">
            {task.title}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#1B202E]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
        <div className="rounded-lg border border-[#222736] bg-[#10131A] p-3 space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-[#7D8597]">Blueprint</span>
            <span className="font-mono text-[#E8EAED]">
              {task.assigned_blueprint_id}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#7D8597]">Status</span>
            <span className="font-mono text-[#E8EAED]">{task.status}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#7D8597]">Budget</span>
            <span className="font-mono text-[#E8EAED]">
              {task.usage.turns_used} Turns · {task.usage.tokens_used} Tok
            </span>
          </div>
        </div>

        {awaitingApproval && task.block_reason?.type === "AwaitingApproval" && (
          <div className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3 space-y-2.5">
            <div className="flex items-start gap-2 text-[#F59E0B]">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <div className="font-medium">
                  Approval Gate: {task.block_reason.action}
                </div>
                <div className="text-[#E8EAED]/90">
                  {task.block_reason.summary}
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => onApprove(task.id, true)}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-md bg-[#38BDF8]/20 border border-[#38BDF8]/40 px-3 py-1.5 text-xs font-medium text-[#38BDF8] hover:bg-[#38BDF8]/30 disabled:opacity-40"
              >
                <Check className="w-3.5 h-3.5" /> Approve
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onApprove(task.id, false)}
                className="flex-1 rounded-md bg-[#1B202E] border border-[#222736] px-3 py-1.5 text-xs font-medium text-[#E8EAED] hover:bg-[#222736] disabled:opacity-40"
              >
                Reject
              </button>
            </div>
          </div>
        )}

        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#7D8597] mb-1.5">
            Worker Output
          </div>
          <pre className="rounded-lg border border-[#222736] bg-[#0B0D12] p-2.5 text-[11px] font-mono text-[#E8EAED]/90 whitespace-pre-wrap max-h-64 overflow-y-auto">
            {logs.length > 0 ? logs.join("\n") : "Noch kein Output."}
          </pre>
        </div>

        {task.result_summary && (
          <div className="rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 p-3 text-xs text-[#E8EAED]">
            {task.result_summary}
          </div>
        )}
      </div>
    </div>
  );
}
