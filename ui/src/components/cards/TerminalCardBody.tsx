import { useState, type FormEvent } from "react";
import { Play, ShieldAlert, Check, Trash2 } from "lucide-react";
import type { CanvasCard } from "../../types/vesper";

interface TerminalCardBodyProps {
  card: CanvasCard;
  folderPath: string;
  onRunCommand: (command: string, approved: boolean) => void;
  onDismissPending: () => void;
  onClearOutput: () => void;
}

export function TerminalCardBody({
  card,
  folderPath,
  onRunCommand,
  onDismissPending,
  onClearOutput,
}: TerminalCardBodyProps) {
  const [cmd, setCmd] = useState("");
  const isRunning = card.status === "running";

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!cmd.trim() || isRunning) return;
    onRunCommand(cmd, false);
    setCmd("");
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="px-2.5 py-1 border-b border-[#222736] bg-[#10131A]/70 flex items-center justify-between text-[10px] font-mono text-[#7D8597]">
        <span className="truncate" title={folderPath}>
          cwd: {folderPath}
        </span>
        <button
          type="button"
          onClick={onClearOutput}
          title="Ausgabe leeren"
          className="p-1 rounded hover:bg-[#1B202E] hover:text-[#E8EAED]"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>

      <pre className="flex-1 overflow-y-auto p-2.5 text-[11px] font-mono text-[#E8EAED]/90 bg-[#0B0D12] whitespace-pre-wrap break-words leading-relaxed">
        {card.terminalLines.join("\n")}
      </pre>

      {card.pendingCommand && (
        <div className="mx-2.5 my-2 rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-2 space-y-1.5">
          <div className="flex items-start gap-1.5 text-[11px] text-[#F59E0B]">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span className="font-mono break-all">
              Gate (shell_exec): {card.pendingCommand}
            </span>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => onRunCommand(card.pendingCommand!, true)}
              className="flex-1 flex items-center justify-center gap-1 rounded bg-[#38BDF8]/20 border border-[#38BDF8]/40 py-1 text-[11px] text-[#38BDF8] hover:bg-[#38BDF8]/30"
            >
              <Check className="w-3 h-3" /> Ausführen
            </button>
            <button
              type="button"
              onClick={onDismissPending}
              className="flex-1 rounded bg-[#1B202E] border border-[#222736] py-1 text-[11px] text-[#E8EAED] hover:bg-[#222736]"
            >
              Verwerfen
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="p-2 border-t border-[#222736] bg-[#151822]"
      >
        <div className="flex items-center gap-1.5 rounded-md bg-[#0B0D12] border border-[#222736] px-2 py-1 focus-within:border-[#38BDF8]/50">
          <span className="text-[11px] font-mono text-[#38BDF8]">$</span>
          <input
            type="text"
            value={cmd}
            onChange={(e) => setCmd(e.target.value)}
            placeholder="Shell-Befehl (z. B. git status)..."
            className="flex-1 bg-transparent text-xs font-mono text-[#E8EAED] placeholder:text-[#7D8597] focus:outline-none"
          />
          <button
            type="submit"
            disabled={isRunning || !cmd.trim()}
            className="p-1 rounded bg-[#38BDF8]/15 text-[#38BDF8] hover:bg-[#38BDF8]/25 disabled:opacity-35"
          >
            <Play className="w-3 h-3" />
          </button>
        </div>
      </form>
    </div>
  );
}
