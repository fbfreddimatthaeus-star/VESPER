import { useState } from "react";
import { FrontDeskChat } from "./components/FrontDeskChat";
import { HierarchySidebar } from "./components/HierarchySidebar";
import { AgentDetailDrawer } from "./components/AgentDetailDrawer";
import { useVesper } from "./hooks/useVesper";

export function App() {
  const { workflow, workerLogs, chat, busy, sendMessage, approveTask, togglePause } =
    useVesper();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const selectedTask =
    selectedTaskId && workflow ? workflow.tasks[selectedTaskId] ?? null : null;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0D0E11] text-[#E8EAED]">
      <FrontDeskChat
        chat={chat}
        workflow={workflow}
        busy={busy}
        onSend={sendMessage}
      />
      <HierarchySidebar
        workflow={workflow}
        selectedTaskId={selectedTaskId}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onSelectTask={(id) =>
          setSelectedTaskId((prev) => (prev === id ? null : id))
        }
        onTogglePause={togglePause}
      />
      <AgentDetailDrawer
        task={selectedTask}
        logs={selectedTaskId ? workerLogs[selectedTaskId] ?? [] : []}
        busy={busy}
        onClose={() => setSelectedTaskId(null)}
        onApprove={approveTask}
      />
    </div>
  );
}

export default App;
