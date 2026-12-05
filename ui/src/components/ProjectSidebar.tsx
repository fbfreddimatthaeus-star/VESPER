import { useState } from "react";
import {
  Search,
  FolderPlus,
  LayoutGrid,
  Crosshair,
  ChevronsUpDown,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  Settings,
  HelpCircle,
} from "lucide-react";
import type { ProjectGitInfo, ProjectItem, WorkspaceView } from "../types/vesper";

interface ProjectSidebarProps {
  projects: ProjectItem[];
  views: WorkspaceView[];
  activeViewId: string;
  activeProjectId?: string;
  gitInfo: ProjectGitInfo;
  onSelectView: (viewId: string) => void;
  onToggleProject: (projectId: string) => void;
  onCollapseAll: () => void;
  onNewProject: () => void;
  onNewView: (projectId: string, kind: "canvas" | "focus") => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
}

export function ProjectSidebar({
  projects,
  views,
  activeViewId,
  activeProjectId,
  gitInfo,
  onSelectView,
  onToggleProject,
  onCollapseAll,
  onNewProject,
  onNewView,
  onOpenSettings,
  onOpenShortcuts,
}: ProjectSidebarProps) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  return (
    <aside className="w-60 shrink-0 bg-[#0B0D12] border-r border-[#222736] flex flex-col select-none">
      {/* Search + Quick Actions */}
      <div className="p-2.5 space-y-2 border-b border-[#222736]/70">
        <div className="flex items-center gap-1.5">
          <div className="flex-1 flex items-center gap-1.5 bg-[#151822] border border-[#222736] rounded-md px-2 py-1 focus-within:border-[#38BDF8]/50">
            <Search className="w-3 h-3 text-[#7D8597] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              className="w-full bg-transparent text-xs text-[#E8EAED] placeholder:text-[#7D8597] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onNewProject}
            title="Neues Projekt / Ordner verknüpfen"
            className="p-1.5 rounded-md text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#151822]"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              activeProjectId && onNewView(activeProjectId, "canvas")
            }
            title="Neuer Canvas"
            className="p-1.5 rounded-md text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#151822]"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              activeProjectId && onNewView(activeProjectId, "focus")
            }
            title="Neue Focus-Ansicht"
            className="p-1.5 rounded-md text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#151822]"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onCollapseAll}
            title="Alle ein-/ausklappen"
            className="p-1.5 rounded-md text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#151822]"
          >
            <ChevronsUpDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Project Tree */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {projects.map((project) => {
          const projectViews = views.filter((v) => {
            if (v.projectId !== project.id) return false;
            if (!q) return true;
            return (
              v.name.toLowerCase().includes(q) ||
              project.name.toLowerCase().includes(q)
            );
          });

          if (q && projectViews.length === 0 && !project.name.toLowerCase().includes(q)) {
            return null;
          }

          const isCurrentProj = project.id === activeProjectId;

          return (
            <div key={project.id} className="space-y-0.5">
              <button
                type="button"
                onClick={() => onToggleProject(project.id)}
                className="w-full flex items-center justify-between px-1.5 py-1.5 rounded-md text-xs text-[#E8EAED] hover:bg-[#151822] transition-colors"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  {project.collapsed ? (
                    <ChevronRight className="w-3 h-3 text-[#7D8597] shrink-0" />
                  ) : (
                    <ChevronDown className="w-3 h-3 text-[#7D8597] shrink-0" />
                  )}
                  {project.collapsed ? (
                    <Folder className="w-3.5 h-3.5 text-[#7D8597] shrink-0" />
                  ) : (
                    <FolderOpen className="w-3.5 h-3.5 text-[#7D8597] shrink-0" />
                  )}
                  <span className="truncate font-medium">{project.name}</span>
                </div>
                {isCurrentProj && gitInfo.is_git_repo && gitInfo.branch && (
                  <span className="text-[10px] font-mono text-[#7D8597] px-1">
                    {gitInfo.branch}
                  </span>
                )}
              </button>

              {!project.collapsed && (
                <div className="pl-4 space-y-0.5">
                  {projectViews.map((view) => {
                    const isActive = view.id === activeViewId;
                    return (
                      <button
                        key={view.id}
                        type="button"
                        onClick={() => onSelectView(view.id)}
                        className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md text-xs transition-colors ${
                          isActive
                            ? "bg-[#151822] text-[#E8EAED] border border-[#222736]"
                            : "text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#151822]/60 border border-transparent"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {view.kind === "canvas" ? (
                            <LayoutGrid className="w-3 h-3 shrink-0" />
                          ) : (
                            <Crosshair className="w-3 h-3 shrink-0 text-[#38BDF8]" />
                          )}
                          <span className="truncate">{view.name}</span>
                        </div>
                        <span className="text-[9px] font-mono uppercase tracking-wider text-[#7D8597] ml-2 shrink-0">
                          {view.kind === "canvas" ? "CANVAS" : "FOCUS"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Footer */}
      <div className="px-3 py-2.5 border-t border-[#222736] flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-full bg-[#151822] border border-[#222736] flex items-center justify-center text-[11px] font-semibold text-[#38BDF8] shrink-0">
            V
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-[#E8EAED] truncate">
              Personal
            </div>
          </div>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#151822] border border-[#222736] text-[#7D8597]">
            Local-First
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onOpenShortcuts}
            title="Tastenkürzel & Tipps"
            className="p-1.5 rounded-md text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#151822]"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            title="Provider & Einstellungen"
            className="p-1.5 rounded-md text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#151822]"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
