import { useState, type FormEvent } from "react";
import { CheckSquare, Square, Plus, Trash2, FileText, ListChecks } from "lucide-react";
import type { CanvasCard, ChecklistItem } from "../../types/vesper";

interface NoteCardBodyProps {
  card: CanvasCard;
  onUpdate: (patch: Partial<CanvasCard>) => void;
}

export function NoteCardBody({ card, onUpdate }: NoteCardBodyProps) {
  const [newItem, setNewItem] = useState("");
  const mode = card.noteMode ?? "checklist";

  const addChecklistItem = (e: FormEvent) => {
    e.preventDefault();
    if (!newItem.trim()) return;
    const next: ChecklistItem = {
      id: `chk-${Date.now().toString(36)}`,
      text: newItem.trim(),
      done: false,
    };
    onUpdate({ checklist: [...card.checklist, next] });
    setNewItem("");
  };

  const toggleItem = (id: string) => {
    onUpdate({
      checklist: card.checklist.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      ),
    });
  };

  const removeItem = (id: string) => {
    onUpdate({
      checklist: card.checklist.filter((item) => item.id !== id),
    });
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="px-2.5 py-1 border-b border-[#222736] bg-[#10131A]/70 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onUpdate({ noteMode: "checklist" })}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] ${
              mode === "checklist"
                ? "bg-[#1B202E] text-[#E8EAED] border border-[#222736]"
                : "text-[#7D8597] hover:text-[#E8EAED]"
            }`}
          >
            <ListChecks className="w-3 h-3" /> Checklist
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ noteMode: "markdown" })}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] ${
              mode === "markdown"
                ? "bg-[#1B202E] text-[#E8EAED] border border-[#222736]"
                : "text-[#7D8597] hover:text-[#E8EAED]"
            }`}
          >
            <FileText className="w-3 h-3" /> Notiz
          </button>
        </div>
        {mode === "checklist" && (
          <span className="text-[10px] font-mono text-[#7D8597]">
            {card.checklist.filter((i) => i.done).length}/{card.checklist.length}
          </span>
        )}
      </div>

      {mode === "checklist" ? (
        <>
          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
            {card.checklist.map((item) => (
              <div
                key={item.id}
                className="group flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-[#1B202E]/60"
              >
                <button
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  className="flex items-center gap-2 text-left text-xs min-w-0 flex-1"
                >
                  {item.done ? (
                    <CheckSquare className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-[#7D8597] shrink-0" />
                  )}
                  <span
                    className={`truncate ${
                      item.done
                        ? "line-through text-[#7D8597]"
                        : "text-[#E8EAED]"
                    }`}
                  >
                    {item.text}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  className="opacity-0 group-hover:opacity-100 p-0.5 text-[#7D8597] hover:text-[#F59E0B]"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={addChecklistItem}
            className="p-2 border-t border-[#222736] bg-[#151822]"
          >
            <div className="flex items-center gap-1.5 rounded-md bg-[#10131A] border border-[#222736] px-2 py-1">
              <input
                type="text"
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
                placeholder="Neuer Punkt..."
                className="flex-1 bg-transparent text-xs text-[#E8EAED] placeholder:text-[#7D8597] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newItem.trim()}
                className="p-1 rounded bg-[#1B202E] text-[#38BDF8] hover:bg-[#222736] disabled:opacity-35"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </form>
        </>
      ) : (
        <textarea
          value={card.noteText}
          onChange={(e) => onUpdate({ noteText: e.target.value })}
          placeholder="Notizen oder Projekt-Briefing hier ablegen..."
          className="flex-1 w-full resize-none bg-[#10131A]/40 p-3 text-xs text-[#E8EAED] placeholder:text-[#7D8597] focus:outline-none leading-relaxed"
        />
      )}
    </div>
  );
}
