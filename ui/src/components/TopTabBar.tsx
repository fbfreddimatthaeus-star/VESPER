import {
  PanelLeft,
  PanelRight,
  Plus,
  X,
  LayoutGrid,
  Crosshair,
  Settings,
} from "lucide-react";
import type { ProjectItem, WorkspaceView } from "../types/vesper";

interface TopTabBarProps {
  projects: ProjectItem[];
  views: WorkspaceView[];
  openTabIds: string[];
  activeViewId: string;
  sidebarOpen: boolean;
  hierarchyOpen: boolean;
  activeWorkflowBlocked: boolean;
  onToggleSidebar: () => void;
  onToggleHierarchy: () => void;
  onSelectTab: (viewId: string) => void;
  onCloseTab: (viewId: string) => void;
  onNewCanvas: () => void;
  onOpenSettings: () => void;
}

export function TopTabBar({
  projects,
  views,
  openTabIds,
  activeViewId,
  sidebarOpen,
  hierarchyOpen,
  activeWorkflowBlocked,
  onToggleSidebar,
  onToggleHierarchy,
  onSelectTab,
  onCloseTab,
  onNewCanvas,
  onOpenSettings,
}: TopTabBarProps) {
  const openViews = openTabIds
    .map((id) => views.find((v) => v.id === id))
    .filter((v): v is WorkspaceView => Boolean(v));

  return (
    <header className="h-10 shrink-0 flex items-center justify-between bg-[#0B0D12] border-b border-[#222736] px-2.5 select-none">
      {/* Left: Logo + Sidebar toggle + Tabs */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <div className="flex items-center gap-2 pr-2">
          <svg
            viewBox="0 0 24 24"
            className="w-4 h-4 shrink-0"
            aria-hidden="true"
          >
            <rect
              x="1.5"
              y="1.5"
              width="21"
              height="21"
              rx="5"
              fill="#151822"
              stroke="#222736"
              strokeWidth="1.5"
            />
            <path
              d="M12 4.8L13.8 10.2L19.2 12L13.8 13.8L12 19.2L10.2 13.8L4.8 12L10.2 10.2Z"
              fill="#38BDF8"
            />
          </svg>
          <span className="text-[13px] font-semibold tracking-tight text-[#E8EAED]">
            vesper
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleSidebar}
          title={sidebarOpen ? "Seitenleiste ausblenden" : "Seitenleiste einblenden"}
          className={`p-1.5 rounded-md transition-colors ${
            sidebarOpen
              ? "text-[#E8EAED] bg-[#151822]"
              : "text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#151822]"
          }`}
        >
          <PanelLeft className="w-3.5 h-3.5" />
        </button>

        {/* Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
          {openViews.map((view) => {
            const proj = projects.find((p) => p.id === view.projectId);
            const active = view.id === activeViewId;
            return (
              <div
                key={view.id}
                onClick={() => onSelectTab(view.id)}
                className={`group flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs cursor-pointer border transition-colors shrink-0 max-w-[200px] ${
                  active
                    ? "bg-[#151822] border-[#222736] text-[#E8EAED]"
                    : "bg-transparent border-transparent text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#151822]/60"
                }`}
              >
                {view.kind === "canvas" ? (
                  <LayoutGrid className="w-3 h-3 text-[#7D8597] shrink-0" />
                ) : (
                  <Crosshair className="w-3 h-3 text-[#38BDF8] shrink-0" />
                )}
                <span className="truncate">
                  {proj ? `${proj.name} · ${view.name}` : view.name}
                </span>
                {openViews.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(view.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-[#222736] text-[#7D8597] hover:text-[#E8EAED]"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={onNewCanvas}
            title="Neuer Canvas"
            className="p-1.5 rounded-md text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#151822] transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Right: Hierarchy drawer toggle + Settings */}
      <div className="flex items-center gap-1.5 pl-2">
        <button
          type="button"
          onClick={onToggleHierarchy}
          title="Live-Hierarchie & Guardrails"
          className={`relative flex items-center gap-1.5 px-2 py-1 rounded-md text-xs transition-colors ${
            hierarchyOpen
              ? "bg-[#151822] text-[#E8EAED] border border-[#222736]"
              : "text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#151822]"
          }`}
        >
          <PanelRight className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Hierarchie</span>
          {activeWorkflowBlocked && (
            <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] animate-pulse" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title="Einstellungen & Provider"
          className="p-1.5 rounded-md text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#151822] transition-colors"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
}
