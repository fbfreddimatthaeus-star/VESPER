import { useState, type FormEvent } from "react";
import { Send, Mic } from "lucide-react";
import type { ChatEntry, WorkflowState } from "../types/vesper";

interface FrontDeskChatProps {
  chat: ChatEntry[];
  workflow: WorkflowState | null;
  busy: boolean;
  onSend: (text: string) => void;
}

export function FrontDeskChat({
  chat,
  workflow,
  busy,
  onSend,
}: FrontDeskChatProps) {
  const [input, setInput] = useState("");

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim() || busy) return;
    onSend(input);
    setInput("");
  };

  const isActive = workflow && workflow.status !== "Completed";

  return (
    <div className="flex flex-1 flex-col min-w-0 bg-[#0D0E11]">
      <header className="flex items-center justify-between px-6 py-4 border-b border-[#23262F]">
        <div className="flex items-center gap-3">
          <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
          <h1 className="text-sm font-medium tracking-wide text-[#E8EAED]">
            VESPER <span className="text-[#8B92A0] font-normal">// Front-Desk</span>
          </h1>
        </div>
        {workflow && (
          <div className="text-xs text-[#8B92A0] flex items-center gap-3">
            <span>
              Turns {workflow.global_budget.turns_used}/{workflow.global_budget.max_turns}
            </span>
            <span className="px-2 py-0.5 rounded bg-[#15171C] border border-[#23262F] text-[#E8EAED]">
              {workflow.status}
            </span>
          </div>
        )}
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-4">
        <div className="max-w-2xl mx-auto space-y-4">
          {chat.map((entry) => (
            <div
              key={entry.id}
              className={`flex ${
                entry.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed border ${
                  entry.role === "user"
                    ? "bg-[#15171C] border-[#23262F] text-[#E8EAED]"
                    : entry.role === "system"
                      ? "bg-[#F59E0B]/10 border-[#F59E0B]/30 text-[#F59E0B]"
                      : "bg-transparent border-[#23262F]/70 text-[#E8EAED]"
                }`}
              >
                <div className="text-[11px] uppercase tracking-wider text-[#8B92A0] mb-1">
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
      </div>

      <form
        onSubmit={handleSubmit}
        className="px-6 py-4 border-t border-[#23262F] bg-[#0D0E11]"
      >
        <div className="max-w-2xl mx-auto flex items-center gap-2 rounded-xl bg-[#15171C] border border-[#23262F] px-3 py-2 focus-within:border-[#38BDF8]/60 transition-colors">
          <button
            type="button"
            title="Voice (Phase 3)"
            className="p-2 rounded-lg text-[#8B92A0] hover:text-[#E8EAED] hover:bg-[#23262F]/50 transition-colors"
          >
            <Mic className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isActive
                ? "Priority-Override an Orchestrator senden..."
                : "Was soll VESPER für dich erledigen?"
            }
            className="flex-1 bg-transparent text-sm text-[#E8EAED] placeholder:text-[#8B92A0] focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="p-2 rounded-lg bg-[#38BDF8]/15 text-[#38BDF8] hover:bg-[#38BDF8]/25 disabled:opacity-40 transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
