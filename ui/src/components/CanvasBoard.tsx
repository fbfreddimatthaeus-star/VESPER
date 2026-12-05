import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Minus,
  Undo2,
  Redo2,
  Maximize2,
  HelpCircle,
  Sparkles,
  Bot,
  Terminal,
  StickyNote,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import type {
  AgentMode,
  CanvasCard,
  CanvasViewport,
  CardKind,
  ChatEntry,
  LocalToolsStatus,
  ProjectGitInfo,
  ProjectItem,
  ProviderProfile,
  WorkflowState,
  WorkspaceView,
} from "../types/vesper";
import { CanvasCardShell } from "./cards/CanvasCardShell";
import { OrchestratorCardBody } from "./cards/OrchestratorCardBody";
import { AgentChatCardBody } from "./cards/AgentChatCardBody";
import { TerminalCardBody } from "./cards/TerminalCardBody";
import { NoteCardBody } from "./cards/NoteCardBody";

interface CanvasBoardProps {
  view: WorkspaceView;
  project: ProjectItem | undefined;
  allCards: CanvasCard[];
  providers: ProviderProfile[];
  localTools: LocalToolsStatus;
  gitInfo: ProjectGitInfo;
  workflow: WorkflowState | null;
  vesperChat: ChatEntry[];
  vesperBusy: boolean;
  undoCount: number;
  redoCount: number;
  onUndo: () => void;
  onRedo: () => void;
  onBeginInteraction: () => void;
  onSetViewport: (vp: CanvasViewport) => void;
  onAddCard: (kind: CardKind) => void;
  onUpdateCard: (
    cardId: string,
    patch: Partial<CanvasCard>,
    recordUndo?: boolean
  ) => void;
  onRemoveCard: (cardId: string) => void;
  onAddEdge: (fromCardId: string, toCardId: string) => void;
  onRemoveEdge: (edgeId: string) => void;
  onSendAgentMessage: (cardId: string, text: string) => void;
  onForwardFlow: (cardId: string, text: string) => void;
  onRunTerminal: (cardId: string, cmd: string, approved: boolean) => void;
  onGitUndo: () => void;
  onSendVesper: (text: string) => void;
  onApproveTask: (taskId: string, approved: boolean) => void;
  onTogglePause: () => void;
  onSelectTask?: (taskId: string) => void;
  onOpenShortcuts: () => void;
}

export function CanvasBoard({
  view,
  project,
  providers,
  localTools,
  gitInfo,
  workflow,
  vesperChat,
  vesperBusy,
  undoCount,
  redoCount,
  onUndo,
  onRedo,
  onBeginInteraction,
  onSetViewport,
  onAddCard,
  onUpdateCard,
  onRemoveCard,
  onAddEdge,
  onRemoveEdge,
  onSendAgentMessage,
  onForwardFlow,
  onRunTerminal,
  onGitUndo,
  onSendVesper,
  onApproveTask,
  onTogglePause,
  onSelectTask,
  onOpenShortcuts,
}: CanvasBoardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [linkingFromId, setLinkingFromId] = useState<string | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const panRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const { viewport, cards, edges } = view;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLinkingFromId(null);
        setAddMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-canvas-ui='true']")) return;
    setSelectedCardId(null);
    setAddMenuOpen(false);
    panRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: viewport.x,
      origY: viewport.y,
    };

    const onMove = (ev: PointerEvent) => {
      if (!panRef.current) return;
      onSetViewport({
        ...viewport,
        x: Math.round(panRef.current.origX + (ev.clientX - panRef.current.startX)),
        y: Math.round(panRef.current.origY + (ev.clientY - panRef.current.startY)),
      });
    };

    const onUp = () => {
      panRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest(".overflow-y-auto, textarea, pre")) {
      // Allow scrolling inside cards unless Ctrl/Meta is held
      if (!e.ctrlKey && !e.metaKey) return;
    }
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cursorX = e.clientX - rect.left;
    const cursorY = e.clientY - rect.top;

    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    const nextZoom = Math.min(1.75, Math.max(0.35, Number((viewport.zoom * factor).toFixed(3))));
    const worldX = (cursorX - viewport.x) / viewport.zoom;
    const worldY = (cursorY - viewport.y) / viewport.zoom;

    onSetViewport({
      zoom: nextZoom,
      x: Math.round(cursorX - worldX * nextZoom),
      y: Math.round(cursorY - worldY * nextZoom),
    });
  };

  const zoomStep = useCallback(
    (delta: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      const cx = rect ? rect.width / 2 : 500;
      const cy = rect ? rect.height / 2 : 350;
      const nextZoom = Math.min(
        1.75,
        Math.max(0.35, Number((viewport.zoom + delta).toFixed(2)))
      );
      const worldX = (cx - viewport.x) / viewport.zoom;
      const worldY = (cy - viewport.y) / viewport.zoom;
      onSetViewport({
        zoom: nextZoom,
        x: Math.round(cx - worldX * nextZoom),
        y: Math.round(cy - worldY * nextZoom),
      });
    },
    [viewport, onSetViewport]
  );

  const fitToScreen = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || cards.length === 0) {
      onSetViewport({ x: 0, y: 0, zoom: 1 });
      return;
    }
    const minX = Math.min(...cards.map((c) => c.x));
    const minY = Math.min(...cards.map((c) => c.y));
    const maxX = Math.max(...cards.map((c) => c.x + c.width));
    const maxY = Math.max(...cards.map((c) => c.y + c.height));
    const contentW = Math.max(100, maxX - minX);
    const contentH = Math.max(100, maxY - minY);
    const pad = 70;
    const scale = Math.min(
      1.1,
      Math.max(
        0.4,
        Math.min((rect.width - pad * 2) / contentW, (rect.height - pad * 2) / contentH)
      )
    );
    const x = Math.round((rect.width - contentW * scale) / 2 - minX * scale);
    const y = Math.round((rect.height - contentH * scale) / 2 - minY * scale);
    onSetViewport({ x, y, zoom: Number(scale.toFixed(2)) });
  }, [cards, onSetViewport]);

  // Minimap bounds calculation
  const minimap = useMemo(() => {
    const mapW = 168;
    const mapH = 104;
    if (cards.length === 0) {
      return { mapW, mapH, scale: 0.08, offsetX: 10, offsetY: 10 };
    }
    const minX = Math.min(-100, ...cards.map((c) => c.x));
    const minY = Math.min(-100, ...cards.map((c) => c.y));
    const maxX = Math.max(1400, ...cards.map((c) => c.x + c.width));
    const maxY = Math.max(850, ...cards.map((c) => c.y + c.height));
    const spanW = maxX - minX;
    const spanH = maxY - minY;
    const scale = Math.min((mapW - 16) / spanW, (mapH - 16) / spanH);
    const offsetX = (mapW - spanW * scale) / 2 - minX * scale;
    const offsetY = (mapH - spanH * scale) / 2 - minY * scale;
    return { mapW, mapH, scale, offsetX, offsetY };
  }, [cards]);

  const dotSpacing = Math.max(10, Math.round(22 * viewport.zoom));

  return (
    <div
      ref={containerRef}
      onPointerDown={handleCanvasPointerDown}
      onWheel={handleWheel}
      style={{
        backgroundPosition: `${viewport.x}px ${viewport.y}px`,
        backgroundSize: `${dotSpacing}px ${dotSpacing}px`,
      }}
      className="relative flex-1 min-w-0 min-h-0 overflow-hidden vesper-canvas-dots cursor-grab active:cursor-grabbing select-none"
    >
      {/* Top Breadcrumb Strip */}
      <div
        data-canvas-ui="true"
        className="absolute top-2.5 left-3.5 z-20 flex items-center gap-2 text-xs text-[#7D8597] pointer-events-auto"
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={undoCount === 0}
            onClick={onUndo}
            title="Rückgängig"
            className="p-1 rounded hover:bg-[#151822] hover:text-[#E8EAED] disabled:opacity-30"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={redoCount === 0}
            onClick={onRedo}
            title="Wiederholen"
            className="p-1 rounded hover:bg-[#151822] hover:text-[#E8EAED] disabled:opacity-30"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <span className="text-[#7D8597]">
          {project?.name ?? "Workspace"}{" "}
          <span className="mx-1 text-[#222736]">/</span>{" "}
          <span className="text-[#E8EAED] font-medium">{view.name}</span>
        </span>

        {linkingFromId && (
          <span className="ml-2 px-2 py-0.5 rounded-full bg-[#38BDF8]/15 border border-[#38BDF8]/40 text-[#38BDF8] text-[11px]">
            Ziel-Card anklicken, um Flow-Pfeil zu verbinden (Esc zum Abbrechen)
          </span>
        )}
      </div>

      {/* World Stage (Cards + SVG Flow Edges) */}
      <div
        style={{
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
          transformOrigin: "0 0",
        }}
        className="absolute top-0 left-0 w-0 h-0"
      >
        {/* Flow Edges Layer */}
        <svg
          className="absolute top-0 left-0 overflow-visible pointer-events-none"
          width="1"
          height="1"
        >
          <defs>
            <marker
              id="vesper-arrow"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L0,6 L7,3 z" fill="#38BDF8" />
            </marker>
          </defs>

          {edges.map((edge) => {
            const from = cards.find((c) => c.id === edge.fromCardId);
            const to = cards.find((c) => c.id === edge.toCardId);
            if (!from || !to) return null;

            const startX = from.x + from.width;
            const startY = from.y + from.height * 0.4;
            const endX = to.x;
            const endY = to.y + to.height * 0.4;
            const dx = Math.max(60, Math.abs(endX - startX) * 0.45);
            const d = `M ${startX} ${startY} C ${startX + dx} ${startY}, ${endX - dx} ${endY}, ${endX} ${endY}`;
            const isFlowActive =
              from.status === "running" || to.status === "running";

            return (
              <g
                key={edge.id}
                className="pointer-events-auto cursor-pointer group"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveEdge(edge.id);
                }}
              >
                <path
                  d={d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                />
                <path
                  d={d}
                  fill="none"
                  stroke={isFlowActive ? "#38BDF8" : "#334155"}
                  strokeWidth={isFlowActive ? 2 : 1.5}
                  className={
                    isFlowActive
                      ? "vesper-flow-animated"
                      : "group-hover:stroke-[#F59E0B]"
                  }
                  markerEnd="url(#vesper-arrow)"
                />
                <title>Flow-Verbindung (Klicken zum Entfernen)</title>
              </g>
            );
          })}
        </svg>

        {/* Cards */}
        {cards.map((card) => {
          const hasFlowTargets = edges.some((e) => e.fromCardId === card.id);
          return (
            <CanvasCardShell
              key={card.id}
              card={card}
              zoom={viewport.zoom}
              selected={selectedCardId === card.id}
              isLinkingSource={linkingFromId === card.id}
              isLinkingMode={linkingFromId !== null}
              onSelect={() => setSelectedCardId(card.id)}
              onBeginInteraction={onBeginInteraction}
              onMove={(x, y) => onUpdateCard(card.id, { x, y }, false)}
              onResize={(width, height) =>
                onUpdateCard(card.id, { width, height }, false)
              }
              onStartLink={() =>
                setLinkingFromId((prev) =>
                  prev === card.id ? null : card.id
                )
              }
              onCompleteLinkTarget={() => {
                if (linkingFromId && linkingFromId !== card.id) {
                  onAddEdge(linkingFromId, card.id);
                }
                setLinkingFromId(null);
              }}
              onRemove={() => onRemoveCard(card.id)}
              onRename={(title) => onUpdateCard(card.id, { title })}
            >
              {card.kind === "orchestrator" && (
                <OrchestratorCardBody
                  chat={vesperChat}
                  workflow={workflow}
                  busy={vesperBusy}
                  hasFlowTargets={hasFlowTargets}
                  onSend={onSendVesper}
                  onApprove={onApproveTask}
                  onTogglePause={onTogglePause}
                  onForwardFlow={(text) => onForwardFlow(card.id, text)}
                  onSelectTask={onSelectTask}
                />
              )}

              {card.kind === "agent_chat" && (
                <AgentChatCardBody
                  card={card}
                  providers={providers}
                  localTools={localTools}
                  gitInfo={gitInfo}
                  hasFlowTargets={hasFlowTargets}
                  onChangeProvider={(providerId) =>
                    onUpdateCard(card.id, { providerId, modelOverride: undefined })
                  }
                  onChangeModel={(modelOverride) =>
                    onUpdateCard(card.id, { modelOverride })
                  }
                  onChangeMode={(mode: AgentMode) =>
                    onUpdateCard(card.id, { mode })
                  }
                  onSend={(text) => onSendAgentMessage(card.id, text)}
                  onGitUndo={onGitUndo}
                  onForwardFlow={(text) => onForwardFlow(card.id, text)}
                />
              )}

              {card.kind === "terminal" && (
                <TerminalCardBody
                  card={card}
                  folderPath={project?.folderPath ?? "."}
                  onRunCommand={(cmd, approved) =>
                    onRunTerminal(card.id, cmd, approved)
                  }
                  onDismissPending={() =>
                    onUpdateCard(card.id, {
                      pendingCommand: null,
                      status: "idle",
                    })
                  }
                  onClearOutput={() =>
                    onUpdateCard(card.id, { terminalLines: [] })
                  }
                />
              )}

              {card.kind === "note" && (
                <NoteCardBody
                  card={card}
                  onUpdate={(patch) => onUpdateCard(card.id, patch)}
                />
              )}
            </CanvasCardShell>
          );
        })}
      </div>

      {/* Right Floating Tool Rail (Morphy-style) */}
      <div
        data-canvas-ui="true"
        className="absolute right-3.5 top-12 z-20 flex flex-col items-center gap-1 bg-[#151822]/95 border border-[#222736] rounded-lg p-1 shadow-xl"
      >
        <div className="relative">
          <button
            type="button"
            onClick={() => setAddMenuOpen((o) => !o)}
            title="Card zum Canvas hinzufügen"
            className="p-1.5 rounded-md text-[#38BDF8] hover:bg-[#1B202E]"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>

          {addMenuOpen && (
            <div className="absolute right-10 top-0 w-52 rounded-lg bg-[#151822] border border-[#222736] shadow-2xl p-1.5 space-y-1 z-30">
              <button
                type="button"
                onClick={() => {
                  onAddCard("agent_chat");
                  setAddMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs text-[#E8EAED] hover:bg-[#1B202E]"
              >
                <Bot className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>Agent Chat Card</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onAddCard("orchestrator");
                  setAddMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs text-[#E8EAED] hover:bg-[#1B202E]"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>Front-Desk & Orchestrator</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onAddCard("note");
                  setAddMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs text-[#E8EAED] hover:bg-[#1B202E]"
              >
                <StickyNote className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>Live Card / Checklist</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onAddCard("terminal");
                  setAddMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs text-[#E8EAED] hover:bg-[#1B202E]"
              >
                <Terminal className="w-3.5 h-3.5 text-[#7D8597]" />
                <span>Terminal (ConPTY)</span>
              </button>
            </div>
          )}
        </div>

        <div className="w-5 h-px bg-[#222736]" />

        <button
          type="button"
          onClick={() => zoomStep(0.1)}
          title="Vergrößern"
          className="p-1.5 rounded-md text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#1B202E]"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => zoomStep(-0.1)}
          title="Verkleinern"
          className="p-1.5 rounded-md text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#1B202E]"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <div className="w-5 h-px bg-[#222736]" />

        <button
          type="button"
          disabled={undoCount === 0}
          onClick={onUndo}
          title="Canvas Rückgängig"
          className="p-1.5 rounded-md text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#1B202E] disabled:opacity-30"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={redoCount === 0}
          onClick={onRedo}
          title="Canvas Wiederholen"
          className="p-1.5 rounded-md text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#1B202E] disabled:opacity-30"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <div className="w-5 h-px bg-[#222736]" />

        <button
          type="button"
          onClick={fitToScreen}
          title="Alle Cards zentrieren"
          className="p-1.5 rounded-md text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#1B202E]"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onOpenShortcuts}
          title="Tastenkürzel & Bedienung"
          className="p-1.5 rounded-md text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#1B202E]"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Bottom-Right Interactive Minimap (Morphy-style) */}
      <div
        data-canvas-ui="true"
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const mx = e.clientX - box.left;
          const my = e.clientY - box.top;
          const worldX = (mx - minimap.offsetX) / minimap.scale;
          const worldY = (my - minimap.offsetY) / minimap.scale;
          const cRect = containerRef.current?.getBoundingClientRect();
          if (!cRect) return;
          onSetViewport({
            ...viewport,
            x: Math.round(cRect.width / 2 - worldX * viewport.zoom),
            y: Math.round(cRect.height / 2 - worldY * viewport.zoom),
          });
        }}
        className="absolute right-3.5 bottom-3 z-20 rounded-lg bg-[#0B0D12]/90 border border-[#222736] shadow-xl overflow-hidden cursor-pointer"
        style={{ width: `${minimap.mapW}px`, height: `${minimap.mapH + 22}px` }}
      >
        <div
          className="relative"
          style={{ width: `${minimap.mapW}px`, height: `${minimap.mapH}px` }}
        >
          {cards.map((c) => (
            <div
              key={c.id}
              style={{
                left: `${c.x * minimap.scale + minimap.offsetX}px`,
                top: `${c.y * minimap.scale + minimap.offsetY}px`,
                width: `${Math.max(8, c.width * minimap.scale)}px`,
                height: `${Math.max(6, c.height * minimap.scale)}px`,
              }}
              className={`absolute rounded-[2px] border ${
                c.status === "running" || selectedCardId === c.id
                  ? "bg-[#38BDF8]/20 border-[#38BDF8]/70"
                  : c.status === "waiting"
                    ? "bg-[#F59E0B]/20 border-[#F59E0B]/70"
                    : "bg-[#1B202E] border-[#334155]/70"
              }`}
            />
          ))}

          {/* Current Viewport Frame */}
          {containerRef.current && (
            <div
              style={{
                left: `${(-viewport.x / viewport.zoom) * minimap.scale + minimap.offsetX}px`,
                top: `${(-viewport.y / viewport.zoom) * minimap.scale + minimap.offsetY}px`,
                width: `${(containerRef.current.clientWidth / viewport.zoom) * minimap.scale}px`,
                height: `${(containerRef.current.clientHeight / viewport.zoom) * minimap.scale}px`,
              }}
              className="absolute border border-[#38BDF8]/60 bg-[#38BDF8]/5 rounded-[2px] pointer-events-none"
            />
          )}
        </div>

        <div className="h-[22px] px-2.5 border-t border-[#222736] flex items-center justify-between text-[10px] font-mono text-[#7D8597]">
          <span>{Math.round(viewport.zoom * 100)}%</span>
          <span>{cards.length} Cards</span>
        </div>
      </div>
    </div>
  );
}
