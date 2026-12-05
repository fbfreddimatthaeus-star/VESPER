import { useState, type FormEvent } from "react";
import {
  Send,
  Mic,
  MicOff,
  Pause,
  Play,
  ShieldAlert,
  Check,
  ArrowRight,
} from "lucide-react";
import type { ChatEntry, WorkflowState } from "../../types/vesper";
import { useVoiceDictation } from "../../hooks/useVoiceDictation";

interface OrchestratorCardBodyProps {
  chat: ChatEntry[];
  workflow: WorkflowState | null;
  busy: boolean;
  hasFlowTargets: boolean;
  onSend: (text: string) => void;
  onApprove: (taskId: string, approved: boolean) => void;
  onTogglePause: () => void;
  onForwardFlow: (text: string) => void;
  onSelectTask?: (taskId: string) => void;
}

export function OrchestratorCardBody({
  chat,
  workflow,
  busy,
  hasFlowTargets,
  onSend,
  onApprove,
  onTogglePause,
  onForwardFlow,
  onSelectTask,
}: OrchestratorCardBodyProps) {
  const [input, setInput] = useState("");
  const voice = useVoiceDictation((transcript) =>
    setInput((prev) => (prev ? `${prev} ${transcript}` : transcript))
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim() || busy) return;
    onSend(input);
    setInput("");
  };

  const isActive = workflow && workflow.status !== "Completed";
  const tasks = workflow ? Object.values(workflow.tasks) : [];
  const blockedTasks = tasks.filter(
    (t) =>
      t.status === "Blocked" && t.block_reason?.type === "AwaitingApproval"
  );
  const lastAssistantText = [...chat]
    .reverse()
    .find((c) => c.role === "frontdesk")?.text;

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Compact Orchestrator Telemetry Bar */}
      <div className="px-3 py-1.5 border-b border-[#222736] bg-[#10131A]/60 flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-1.5 py-0.5 rounded bg-[#1B202E] border border-[#222736] font-mono text-[#E8EAED]">
            {workflow ? workflow.status : "Idle"}
          </span>
          {workflow && (
            <span className="font-mono text-[#7D8597] truncate">
              Turns {workflow.global_budget.turns_used}/
              {workflow.global_budget.max_turns} · Worker{" "}
              {workflow.active_workers.length}/{workflow.spawn_limit}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {workflow && workflow.status !== "Completed" && (
            <button
              type="button"
              onClick={onTogglePause}
              title={workflow.status === "Paused" ? "Fortsetzen" : "Pausieren"}
              className="p-1 rounded hover:bg-[#1B202E] text-[#7D8597] hover:text-[#E8EAED]"
            >
              {workflow.status === "Paused" ? (
                <Play className="w-3 h-3 text-[#38BDF8]" />
              ) : (
                <Pause className="w-3 h-3" />
              )}
            </button>
          )}
          {hasFlowTargets && lastAssistantText && (
            <button
              type="button"
              onClick={() => onForwardFlow(lastAssistantText)}
              title="Letzte Front-Desk-Antwort an verknüpfte Flow-Cards senden"
              className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#38BDF8]/10 text-[#38BDF8] hover:bg-[#38BDF8]/20 text-[10px]"
            >
              <span>Flow</span>
              <ArrowRight className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
      </div>

      {/* Task Pills Strip */}
      {tasks.length > 0 && (
        <div className="px-3 py-1.5 border-b border-[#222736]/70 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {tasks.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTask?.(t.id)}
              className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#1B202E] border border-[#222736] hover:border-[#38BDF8]/50 text-[10px] text-[#E8EAED] shrink-0"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  t.status === "Running"
                    ? "bg-[#38BDF8] animate-pulse"
                    : t.status === "Blocked"
                      ? "bg-[#F59E0B] animate-pulse"
                      : t.status === "Done"
                        ? "bg-[#10B981]"
                        : "bg-[#7D8597]"
                }`}
              />
              <span className="truncate max-w-[140px]">{t.title}</span>
            </button>
          ))}
        </div>
      )}

      {/* Chat Stream */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {chat.map((entry) => (
          <div
            key={entry.id}
            className={`flex ${
              entry.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[88%] rounded-lg px-3 py-2 text-xs leading-relaxed border ${
                entry.role === "user"
                  ? "bg-[#1B202E] border-[#222736] text-[#E8EAED]"
                  : entry.role === "system"
                    ? "bg-[#F59E0B]/10 border-[#F59E0B]/30 text-[#F59E0B]"
                    : "bg-[#10131A]/70 border-[#222736]/80 text-[#E8EAED]"
              }`}
            >
              <div className="text-[10px] uppercase tracking-wider text-[#7D8597] mb-0.5">
                {entry.role === "user"
                  ? "Du"
                  : entry.role === "system"
                    ? "Guardrail"
                    : "Front-Desk"}
              </div>
              <p className="whitespace-pre-wrap">{entry.text}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Inline Approval Gate */}
      {blockedTasks.map((t) =>
        t.block_reason?.type === "AwaitingApproval" ? (
          <div
            key={t.id}
            className="mx-3 mb-2 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-2.5 space-y-2"
          >
            <div className="flex items-start gap-2 text-xs text-[#F59E0B]">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="font-medium">
                  Approval Gate: {t.block_reason.action}
                </div>
                <div className="text-[11px] text-[#E8EAED]/90">
                  {t.block_reason.summary}
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => onApprove(t.id, true)}
                className="flex-1 flex items-center justify-center gap-1 rounded bg-[#38BDF8]/20 border border-[#38BDF8]/40 px-2.5 py-1 text-[11px] font-medium text-[#38BDF8] hover:bg-[#38BDF8]/30 disabled:opacity-40"
              >
                <Check className="w-3 h-3" /> Approve
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onApprove(t.id, false)}
                className="flex-1 rounded bg-[#1B202E] border border-[#222736] px-2.5 py-1 text-[11px] font-medium text-[#E8EAED] hover:bg-[#222736] disabled:opacity-40"
              >
                Reject
              </button>
            </div>
          </div>
        ) : null
      )}

      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 border-t border-[#222736] bg-[#151822]"
      >
        <div className="flex items-center gap-1.5 rounded-lg bg-[#10131A] border border-[#222736] px-2.5 py-1.5 focus-within:border-[#38BDF8]/50">
          {voice.supported && (
            <button
              type="button"
              onClick={voice.toggle}
              title="Spracheingabe (Deutsch)"
              className={`p-1 rounded transition-colors ${
                voice.listening
                  ? "text-[#38BDF8] bg-[#38BDF8]/15 animate-pulse"
                  : "text-[#7D8597] hover:text-[#E8EAED]"
              }`}
            >
              {voice.listening ? (
                <MicOff className="w-3.5 h-3.5" />
              ) : (
                <Mic className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isActive
                ? "Priority-Override an Orchestrator..."
                : "Auftrag an VESPER Front-Desk..."
            }
            className="flex-1 bg-transparent text-xs text-[#E8EAED] placeholder:text-[#7D8597] focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="p-1.5 rounded bg-[#38BDF8]/15 text-[#38BDF8] hover:bg-[#38BDF8]/25 disabled:opacity-35 transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>
    </div>
  );
}
