import { ChevronRight, ChevronLeft, Pause, Play } from "lucide-react";
import type { TaskNode, TaskStatus, WorkflowState } from "../types/vesper";

interface HierarchySidebarProps {
  workflow: WorkflowState | null;
  selectedTaskId: string | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectTask: (taskId: string) => void;
  onTogglePause: () => void;
}

function statusDotColor(status: TaskStatus): string {
  switch (status) {
    case "Running":
      return "bg-[#38BDF8] animate-pulse";
    case "Blocked":
      return "bg-[#F59E0B] animate-pulse";
    case "Done":
      return "bg-emerald-400";
    case "Review":
      return "bg-indigo-400";
    default:
      return "bg-[#8B92A0]";
  }
}

export function HierarchySidebar({
  workflow,
  selectedTaskId,
  collapsed,
  onToggleCollapse,
  onSelectTask,
  onTogglePause,
}: HierarchySidebarProps) {
  if (collapsed) {
    return (
      <aside className="w-11 border-l border-[#23262F] bg-[#15171C] flex flex-col items-center py-4">
        <button
          onClick={onToggleCollapse}
          title="Hierarchie einblenden"
          className="p-1.5 rounded-lg text-[#8B92A0] hover:text-[#E8EAED] hover:bg-[#23262F]"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </aside>
    );
  }

  const tasks: TaskNode[] = workflow ? Object.values(workflow.tasks) : [];

  return (
    <aside className="w-80 border-l border-[#23262F] bg-[#15171C] flex flex-col">
      <div className="flex items-center justify-between px-4 py-4 border-b border-[#23262F]">
        <span className="text-xs font-medium uppercase tracking-wider text-[#8B92A0]">
          Live-Hierarchie
        </span>
        <div className="flex items-center gap-1">
          {workflow && workflow.status !== "Completed" && (
            <button
              onClick={onTogglePause}
              title={workflow.status === "Paused" ? "Fortsetzen" : "Pausieren"}
              className="p-1.5 rounded-lg text-[#8B92A0] hover:text-[#E8EAED] hover:bg-[#23262F]"
            >
              {workflow.status === "Paused" ? (
                <Play className="w-3.5 h-3.5 text-[#38BDF8]" />
              ) : (
                <Pause className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <button
            onClick={onToggleCollapse}
            title="Einklappen"
            className="p-1.5 rounded-lg text-[#8B92A0] hover:text-[#E8EAED] hover:bg-[#23262F]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {!workflow ? (
          <p className="text-xs text-[#8B92A0]">
            Kein aktiver Workflow. Starte eine Anfrage im Front-Desk.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="rounded-lg border border-[#23262F] bg-[#0D0E11] p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#E8EAED]">
                  Orchestrator
                </span>
                <span className="text-[11px] text-[#8B92A0]">
                  Worker {workflow.active_workers.length}/{workflow.spawn_limit}
                </span>
              </div>
              <div className="mt-1 text-xs text-[#8B92A0] truncate">
                {workflow.title}
              </div>
            </div>

            <div className="pl-3 border-l border-[#23262F] space-y-2">
              {tasks.map((task) => {
                const isSelected = selectedTaskId === task.id;
                return (
                  <button
                    key={task.id}
                    onClick={() => onSelectTask(task.id)}
                    className={`w-full text-left rounded-lg border p-2.5 transition-colors ${
                      isSelected
                        ? "border-[#38BDF8]/60 bg-[#0D0E11]"
                        : "border-[#23262F] bg-[#0D0E11]/60 hover:border-[#38BDF8]/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${statusDotColor(
                            task.status
                          )}`}
                        />
                        <span className="text-xs font-medium text-[#E8EAED] truncate">
                          {task.title}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-[#8B92A0] shrink-0">
                        {task.status}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[#8B92A0]">
                      <span className="font-mono truncate">
                        {task.assigned_worker_id ?? task.assigned_blueprint_id}
                      </span>
                      <span>T{task.usage.turns_used}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
