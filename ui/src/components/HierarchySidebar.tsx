import { Pause, Play, X } from "lucide-react";
import type { TaskNode, TaskStatus, WorkflowState } from "../types/vesper";

interface HierarchySidebarProps {
  workflow: WorkflowState | null;
  selectedTaskId: string | null;
  onClose: () => void;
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
      return "bg-[#10B981]";
    case "Review":
      return "bg-sky-300";
    default:
      return "bg-[#7D8597]";
  }
}

export function HierarchySidebar({
  workflow,
  selectedTaskId,
  onClose,
  onSelectTask,
  onTogglePause,
}: HierarchySidebarProps) {
  const tasks: TaskNode[] = workflow ? Object.values(workflow.tasks) : [];

  return (
    <aside className="w-72 shrink-0 border-l border-[#222736] bg-[#0B0D12] flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#222736]">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[#7D8597]">
          Live-Hierarchie
        </span>
        <div className="flex items-center gap-1">
          {workflow && workflow.status !== "Completed" && (
            <button
              type="button"
              onClick={onTogglePause}
              title={workflow.status === "Paused" ? "Fortsetzen" : "Pausieren"}
              className="p-1 rounded text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#151822]"
            >
              {workflow.status === "Paused" ? (
                <Play className="w-3.5 h-3.5 text-[#38BDF8]" />
              ) : (
                <Pause className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Schließen"
            className="p-1 rounded text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#151822]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {!workflow ? (
          <p className="text-xs text-[#7D8597]">
            Kein aktiver Orchestrator-Workflow. Starte eine Aufgabe im
            Front-Desk.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="rounded-lg border border-[#222736] bg-[#151822] p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#E8EAED]">
                  Orchestrator
                </span>
                <span className="text-[11px] font-mono text-[#7D8597]">
                  Worker {workflow.active_workers.length}/{workflow.spawn_limit}
                </span>
              </div>
              <div className="mt-1 text-xs text-[#7D8597] truncate">
                {workflow.title}
              </div>
            </div>

            <div className="pl-3 border-l border-[#222736] space-y-2">
              {tasks.map((task) => {
                const isSelected = selectedTaskId === task.id;
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onSelectTask(task.id)}
                    className={`w-full text-left rounded-lg border p-2.5 transition-colors ${
                      isSelected
                        ? "border-[#38BDF8]/60 bg-[#151822]"
                        : "border-[#222736] bg-[#151822]/60 hover:border-[#38BDF8]/30"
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
                      <span className="text-[10px] font-mono text-[#7D8597] shrink-0">
                        {task.status}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[#7D8597]">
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
