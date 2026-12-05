import { LayoutGrid, Columns, Rows, Sparkles } from "lucide-react";
import type {
  AgentMode,
  CanvasCard,
  ChatEntry,
  FocusLayout,
  LocalToolsStatus,
  ProjectGitInfo,
  ProjectItem,
  ProviderProfile,
  WorkflowState,
  WorkspaceView,
} from "../types/vesper";
import { OrchestratorCardBody } from "./cards/OrchestratorCardBody";
import { AgentChatCardBody } from "./cards/AgentChatCardBody";

interface FocusViewProps {
  view: WorkspaceView;
  project: ProjectItem | undefined;
  projectCanvasCards: CanvasCard[];
  canvasViewId: string | undefined;
  providers: ProviderProfile[];
  localTools: LocalToolsStatus;
  gitInfo: ProjectGitInfo;
  workflow: WorkflowState | null;
  vesperChat: ChatEntry[];
  vesperBusy: boolean;
  onSetLayout: (layout: FocusLayout) => void;
  onSendVesper: (text: string) => void;
  onApproveTask: (taskId: string, approved: boolean) => void;
  onTogglePause: () => void;
  onUpdateCanvasCard: (
    viewId: string,
    cardId: string,
    patch: Partial<CanvasCard>
  ) => void;
  onSendAgentMessage: (viewId: string, cardId: string, text: string) => void;
  onGitUndo: () => void;
  onSelectTask?: (taskId: string) => void;
}

export function FocusView({
  view,
  project,
  projectCanvasCards,
  canvasViewId,
  providers,
  localTools,
  gitInfo,
  workflow,
  vesperChat,
  vesperBusy,
  onSetLayout,
  onSendVesper,
  onApproveTask,
  onTogglePause,
  onUpdateCanvasCard,
  onSendAgentMessage,
  onGitUndo,
  onSelectTask,
}: FocusViewProps) {
  const layout: FocusLayout = view.focusLayout ?? "frontdesk";
  const agentCards = projectCanvasCards.filter((c) => c.kind === "agent_chat");

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#10131A]">
      {/* Focus Sub-Header */}
      <div className="h-10 shrink-0 px-4 border-b border-[#222736] bg-[#0B0D12]/60 flex items-center justify-between">
        <div className="text-xs text-[#7D8597]">
          {project?.name ?? "Workspace"}{" "}
          <span className="mx-1 text-[#222736]">/</span>{" "}
          <span className="text-[#E8EAED] font-medium">{view.name}</span>
        </div>

        <div className="flex items-center gap-1 bg-[#151822] border border-[#222736] rounded-lg p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => onSetLayout("frontdesk")}
            className={`flex items-center gap-1 px-2 py-1 rounded ${
              layout === "frontdesk"
                ? "bg-[#1B202E] text-[#E8EAED]"
                : "text-[#7D8597] hover:text-[#E8EAED]"
            }`}
          >
            <Sparkles className="w-3 h-3 text-[#38BDF8]" /> Front-Desk
          </button>
          <button
            type="button"
            onClick={() => onSetLayout("tiles")}
            className={`flex items-center gap-1 px-2 py-1 rounded ${
              layout === "tiles"
                ? "bg-[#1B202E] text-[#E8EAED]"
                : "text-[#7D8597] hover:text-[#E8EAED]"
            }`}
          >
            <LayoutGrid className="w-3 h-3" /> Tiles
          </button>
          <button
            type="button"
            onClick={() => onSetLayout("stage")}
            className={`flex items-center gap-1 px-2 py-1 rounded ${
              layout === "stage"
                ? "bg-[#1B202E] text-[#E8EAED]"
                : "text-[#7D8597] hover:text-[#E8EAED]"
            }`}
          >
            <Columns className="w-3 h-3" /> Stage
          </button>
          <button
            type="button"
            onClick={() => onSetLayout("strip")}
            className={`flex items-center gap-1 px-2 py-1 rounded ${
              layout === "strip"
                ? "bg-[#1B202E] text-[#E8EAED]"
                : "text-[#7D8597] hover:text-[#E8EAED]"
            }`}
          >
            <Rows className="w-3 h-3" /> Strip
          </button>
        </div>
      </div>

      {/* Content */}
      {layout === "frontdesk" ? (
        <div className="flex-1 min-h-0 flex justify-center p-4 overflow-hidden">
          <div className="w-full max-w-3xl rounded-xl bg-[#151822] border border-[#222736] flex flex-col overflow-hidden shadow-2xl">
            <OrchestratorCardBody
              chat={vesperChat}
              workflow={workflow}
              busy={vesperBusy}
              hasFlowTargets={false}
              onSend={onSendVesper}
              onApprove={onApproveTask}
              onTogglePause={onTogglePause}
              onForwardFlow={() => {}}
              onSelectTask={onSelectTask}
            />
          </div>
        </div>
      ) : (
        <div
          className={`flex-1 min-h-0 p-4 overflow-auto ${
            layout === "tiles"
              ? "grid grid-cols-1 md:grid-cols-2 gap-4"
              : layout === "strip"
                ? "flex gap-4 overflow-x-auto"
                : "grid grid-cols-1 lg:grid-cols-3 gap-4"
          }`}
        >
          <div
            className={`rounded-xl bg-[#151822] border border-[#222736] flex flex-col overflow-hidden min-h-[420px] ${
              layout === "stage" ? "lg:col-span-2" : ""
            } ${layout === "strip" ? "w-[420px] shrink-0" : ""}`}
          >
            <div className="px-3 py-2 border-b border-[#222736] text-xs font-medium text-[#E8EAED] flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>VESPER Front-Desk & Orchestrator</span>
            </div>
            <OrchestratorCardBody
              chat={vesperChat}
              workflow={workflow}
              busy={vesperBusy}
              hasFlowTargets={false}
              onSend={onSendVesper}
              onApprove={onApproveTask}
              onTogglePause={onTogglePause}
              onForwardFlow={() => {}}
              onSelectTask={onSelectTask}
            />
          </div>

          {agentCards.map((card) => (
            <div
              key={card.id}
              className={`rounded-xl bg-[#151822] border border-[#222736] flex flex-col overflow-hidden min-h-[420px] ${
                layout === "strip" ? "w-[400px] shrink-0" : ""
              }`}
            >
              <div className="px-3 py-2 border-b border-[#222736] text-xs font-medium text-[#E8EAED]">
                {card.title}
              </div>
              {canvasViewId && (
                <AgentChatCardBody
                  card={card}
                  providers={providers}
                  localTools={localTools}
                  gitInfo={gitInfo}
                  hasFlowTargets={false}
                  onChangeProvider={(providerId) =>
                    onUpdateCanvasCard(canvasViewId, card.id, {
                      providerId,
                      modelOverride: undefined,
                    })
                  }
                  onChangeModel={(modelOverride) =>
                    onUpdateCanvasCard(canvasViewId, card.id, { modelOverride })
                  }
                  onChangeMode={(mode: AgentMode) =>
                    onUpdateCanvasCard(canvasViewId, card.id, { mode })
                  }
                  onSend={(text) =>
                    onSendAgentMessage(canvasViewId, card.id, text)
                  }
                  onGitUndo={onGitUndo}
                  onForwardFlow={() => {}}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
