import { useRef, type ReactNode } from "react";
import {
  Bot,
  Sparkles,
  Terminal,
  StickyNote,
  Link2,
  X,
} from "lucide-react";
import type { CanvasCard, CardStatus } from "../../types/vesper";

interface CanvasCardShellProps {
  card: CanvasCard;
  zoom: number;
  selected: boolean;
  isLinkingSource: boolean;
  isLinkingMode: boolean;
  onSelect: () => void;
  onBeginInteraction: () => void;
  onMove: (x: number, y: number) => void;
  onResize: (width: number, height: number) => void;
  onStartLink: () => void;
  onCompleteLinkTarget: () => void;
  onRemove: () => void;
  onRename: (title: string) => void;
  children: ReactNode;
}

function statusDot(status: CardStatus): string {
  switch (status) {
    case "running":
      return "bg-[#38BDF8] animate-pulse";
    case "waiting":
      return "bg-[#F59E0B] animate-pulse";
    case "done":
      return "bg-[#10B981]";
    case "error":
      return "bg-rose-400";
    default:
      return "bg-[#7D8597]/70";
  }
}

function cardIcon(kind: CanvasCard["kind"]) {
  switch (kind) {
    case "orchestrator":
      return <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />;
    case "agent_chat":
      return <Bot className="w-3.5 h-3.5 text-[#E8EAED]" />;
    case "terminal":
      return <Terminal className="w-3.5 h-3.5 text-[#7D8597]" />;
    case "note":
      return <StickyNote className="w-3.5 h-3.5 text-[#F59E0B]" />;
  }
}

export function CanvasCardShell({
  card,
  zoom,
  selected,
  isLinkingSource,
  isLinkingMode,
  onSelect,
  onBeginInteraction,
  onMove,
  onResize,
  onStartLink,
  onCompleteLinkTarget,
  onRemove,
  onRename,
  children,
}: CanvasCardShellProps) {
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const resizeRef = useRef<{
    startX: number;
    startY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, input, select")) return;
    e.stopPropagation();
    onSelect();
    if (isLinkingMode && !isLinkingSource) {
      onCompleteLinkTarget();
      return;
    }

    onBeginInteraction();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: card.x,
      origY: card.y,
    };

    const handleMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      const dx = (ev.clientX - dragRef.current.startX) / zoom;
      const dy = (ev.clientY - dragRef.current.startY) / zoom;
      onMove(
        Math.round(dragRef.current.origX + dx),
        Math.round(dragRef.current.origY + dy)
      );
    };

    const handleUp = () => {
      dragRef.current = null;
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    onSelect();
    onBeginInteraction();
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origW: card.width,
      origH: card.height,
    };

    const handleMove = (ev: PointerEvent) => {
      if (!resizeRef.current) return;
      const dx = (ev.clientX - resizeRef.current.startX) / zoom;
      const dy = (ev.clientY - resizeRef.current.startY) / zoom;
      onResize(
        Math.max(280, Math.round(resizeRef.current.origW + dx)),
        Math.max(200, Math.round(resizeRef.current.origH + dy))
      );
    };

    const handleUp = () => {
      resizeRef.current = null;
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  const borderClass = isLinkingSource
    ? "border-[#38BDF8] shadow-[0_0_0_1px_rgba(56,189,248,0.4)]"
    : card.status === "waiting"
      ? "border-[#F59E0B]/60"
      : selected
        ? "border-[#38BDF8]/60"
        : isLinkingMode
          ? "border-[#38BDF8]/40 hover:border-[#38BDF8]"
          : "border-[#222736]";

  return (
    <div
      onPointerDown={(e) => {
        e.stopPropagation();
        onSelect();
        if (isLinkingMode && !isLinkingSource) {
          onCompleteLinkTarget();
        }
      }}
      style={{
        transform: `translate(${card.x}px, ${card.y}px)`,
        width: `${card.width}px`,
        height: `${card.height}px`,
      }}
      className={`absolute top-0 left-0 rounded-xl bg-[#151822] border ${borderClass} shadow-2xl flex flex-col overflow-hidden transition-[border-color]`}
    >
      {/* Draggable Card Header */}
      <div
        onPointerDown={handleHeaderPointerDown}
        className="h-9 shrink-0 px-3 bg-[#151822] border-b border-[#222736] flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing select-none"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className={`w-2 h-2 rounded-full shrink-0 ${statusDot(card.status)}`} />
          {cardIcon(card.kind)}
          <input
            type="text"
            value={card.title}
            onChange={(e) => onRename(e.target.value)}
            className="bg-transparent text-xs font-medium text-[#E8EAED] truncate focus:outline-none focus:bg-[#1B202E] px-1 rounded min-w-0 flex-1"
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onStartLink();
            }}
            title="Flow-Pfeil zu einer anderen Card ziehen"
            className={`p-1 rounded transition-colors ${
              isLinkingSource
                ? "bg-[#38BDF8]/20 text-[#38BDF8]"
                : "text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#1B202E]"
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            title="Card schließen"
            className="p-1 rounded text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#1B202E]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Card Body */}
      <div className="flex-1 min-h-0 flex flex-col">{children}</div>

      {/* Resize Corner Handle */}
      <div
        onPointerDown={handleResizePointerDown}
        title="Größe ändern"
        className="absolute bottom-0 right-0 w-3.5 h-3.5 cursor-nwse-resize flex items-end justify-end p-0.5"
      >
        <span className="w-2 h-2 border-r border-b border-[#7D8597]/60 rounded-br-[2px]" />
      </div>
    </div>
  );
}
