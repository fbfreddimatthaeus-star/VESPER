import { X } from "lucide-react";

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  const items = [
    ["Canvas verschieben", "Auf freien Hintergrund klicken & ziehen"],
    ["Zoomen", "Mausrad oder + / − in der Tool-Rail"],
    ["Flow erstellen", "Link-Icon im Card-Header → Ziel-Card anklicken"],
    ["Flow löschen", "Auf einen Verbindungspfeil klicken"],
    ["Rückgängig / Wiederholen", "Ctrl/Cmd + Z · Ctrl/Cmd + Shift + Z"],
    ["Einstellungen", "Ctrl/Cmd + ,"],
    ["Look-Only Modus", "In jeder Agent-Card oben umschaltbar (nur lesen)"],
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl bg-[#151822] border border-[#222736] shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#222736] bg-[#0B0D12] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#E8EAED]">
            Bedienung & Tastenkürzel
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#7D8597] hover:text-[#E8EAED]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-2.5 text-xs">
          {items.map(([k, v]) => (
            <div
              key={k}
              className="flex items-center justify-between gap-4 border-b border-[#222736]/60 pb-2 last:border-none last:pb-0"
            >
              <span className="text-[#E8EAED] font-medium">{k}</span>
              <span className="text-[#7D8597] text-right">{v}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
