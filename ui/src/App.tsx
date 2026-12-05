import { useEffect, useState } from "react";
import { TopTabBar } from "./components/TopTabBar";
import { ProjectSidebar } from "./components/ProjectSidebar";
import { CanvasBoard } from "./components/CanvasBoard";
import { FocusView } from "./components/FocusView";
import { StatusBar } from "./components/StatusBar";
import { HierarchySidebar } from "./components/HierarchySidebar";
import { AgentDetailDrawer } from "./components/AgentDetailDrawer";
import { SettingsModal } from "./components/SettingsModal";
import { NewProjectModal } from "./components/NewProjectModal";
import { ShortcutsModal } from "./components/ShortcutsModal";
import { useVesper } from "./hooks/useVesper";
import { useWorkspace } from "./hooks/useWorkspace";

export function App() {
  const {
    workflow,
    workerLogs,
    chat: vesperChat,
    busy: vesperBusy,
    sendMessage: sendVesperMessage,
    approveTask,
    togglePause,
  } = useVesper();

  const {
    workspace,
    activeView,
    activeProject,
    providerSettings,
    localTools,
    blueprints,
    gitInfo,
    undoCount,
    redoCount,
    undo,
    redo,
    pushUndoSnapshot,
    saveSettings,
    refreshTools,
    selectView,
    closeTab,
    createProject,
    toggleProjectCollapsed,
    collapseAllProjects,
    createView,
    setFocusLayout,
    setViewport,
    addCardToView,
    updateCard,
    removeCard,
    addFlowEdge,
    removeFlowEdge,
    sendCardMessage,
    forwardFlowToLinkedCards,
    runCardTerminal,
    undoGitChanges,
  } = useWorkspace();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [hierarchyOpen, setHierarchyOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // Global keyboard shortcuts (Undo, Redo, Settings)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      if (e.key.toLowerCase() === "z" && !e.shiftKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        e.preventDefault();
        undo();
      } else if (
        (e.key.toLowerCase() === "z" && e.shiftKey) ||
        e.key.toLowerCase() === "y"
      ) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        e.preventDefault();
        redo();
      } else if (e.key === ",") {
        e.preventDefault();
        setSettingsOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  // Open Hierarchy drawer automatically when a task blocks for approval
  useEffect(() => {
    if (workflow?.status === "Blocked") {
      const blocked = Object.values(workflow.tasks).find(
        (t) =>
          t.status === "Blocked" && t.block_reason?.type === "AwaitingApproval"
      );
      if (blocked) {
        setSelectedTaskId(blocked.id);
      }
    }
  }, [workflow]);

  const selectedTask =
    selectedTaskId && workflow ? workflow.tasks[selectedTaskId] ?? null : null;
  const projectCanvasView = workspace.views.find(
    (v) => v.projectId === activeProject?.id && v.kind === "canvas"
  );
  const activeWorkflowBlocked = workflow?.status === "Blocked";

  const handleSelectTask = (taskId: string) => {
    setHierarchyOpen(true);
    setSelectedTaskId((prev) => (prev === taskId ? null : taskId));
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#0B0D12] text-[#E8EAED]">
      <TopTabBar
        projects={workspace.projects}
        views={workspace.views}
        openTabIds={workspace.openTabIds}
        activeViewId={activeView?.id ?? ""}
        sidebarOpen={sidebarOpen}
        hierarchyOpen={hierarchyOpen}
        activeWorkflowBlocked={activeWorkflowBlocked}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        onToggleHierarchy={() => setHierarchyOpen((o) => !o)}
        onSelectTab={selectView}
        onCloseTab={closeTab}
        onNewCanvas={() =>
          activeProject && createView(activeProject.id, "canvas")
        }
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {sidebarOpen && (
          <ProjectSidebar
            projects={workspace.projects}
            views={workspace.views}
            activeViewId={activeView?.id ?? ""}
            activeProjectId={activeProject?.id}
            gitInfo={gitInfo}
            onSelectView={selectView}
            onToggleProject={toggleProjectCollapsed}
            onCollapseAll={collapseAllProjects}
            onNewProject={() => setNewProjectOpen(true)}
            onNewView={createView}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenShortcuts={() => setShortcutsOpen(true)}
          />
        )}

        {activeView?.kind === "focus" ? (
          <FocusView
            view={activeView}
            project={activeProject}
            projectCanvasCards={projectCanvasView?.cards ?? []}
            canvasViewId={projectCanvasView?.id}
            providers={providerSettings.providers}
            localTools={localTools}
            gitInfo={gitInfo}
            workflow={workflow}
            vesperChat={vesperChat}
            vesperBusy={vesperBusy}
            onSetLayout={(layout) => setFocusLayout(activeView.id, layout)}
            onSendVesper={sendVesperMessage}
            onApproveTask={approveTask}
            onTogglePause={togglePause}
            onUpdateCanvasCard={updateCard}
            onSendAgentMessage={sendCardMessage}
            onGitUndo={() =>
              activeProject && undoGitChanges(activeProject.folderPath)
            }
            onSelectTask={handleSelectTask}
          />
        ) : activeView ? (
          <CanvasBoard
            view={activeView}
            project={activeProject}
            allCards={activeView.cards}
            providers={providerSettings.providers}
            localTools={localTools}
            gitInfo={gitInfo}
            workflow={workflow}
            vesperChat={vesperChat}
            vesperBusy={vesperBusy}
            undoCount={undoCount}
            redoCount={redoCount}
            onUndo={undo}
            onRedo={redo}
            onBeginInteraction={() => pushUndoSnapshot(workspace)}
            onSetViewport={(vp) => setViewport(activeView.id, vp, false)}
            onAddCard={(kind) => addCardToView(activeView.id, kind)}
            onUpdateCard={(cardId, patch, recordUndo = true) =>
              updateCard(activeView.id, cardId, patch, recordUndo)
            }
            onRemoveCard={(cardId) => removeCard(activeView.id, cardId)}
            onAddEdge={(fromId, toId) =>
              addFlowEdge(activeView.id, fromId, toId)
            }
            onRemoveEdge={(edgeId) => removeFlowEdge(activeView.id, edgeId)}
            onSendAgentMessage={(cardId, text) =>
              sendCardMessage(activeView.id, cardId, text)
            }
            onForwardFlow={(cardId, text) =>
              forwardFlowToLinkedCards(activeView.id, cardId, text)
            }
            onRunTerminal={(cardId, cmd, approved) =>
              runCardTerminal(activeView.id, cardId, cmd, approved)
            }
            onGitUndo={() =>
              activeProject && undoGitChanges(activeProject.folderPath)
            }
            onSendVesper={sendVesperMessage}
            onApproveTask={approveTask}
            onTogglePause={togglePause}
            onSelectTask={handleSelectTask}
            onOpenShortcuts={() => setShortcutsOpen(true)}
          />
        ) : null}

        {hierarchyOpen && (
          <HierarchySidebar
            workflow={workflow}
            selectedTaskId={selectedTaskId}
            onClose={() => setHierarchyOpen(false)}
            onSelectTask={(id) =>
              setSelectedTaskId((prev) => (prev === id ? null : id))
            }
            onTogglePause={togglePause}
          />
        )}

        {hierarchyOpen && (
          <AgentDetailDrawer
            task={selectedTask}
            logs={selectedTaskId ? workerLogs[selectedTaskId] ?? [] : []}
            busy={vesperBusy}
            onClose={() => setSelectedTaskId(null)}
            onApprove={approveTask}
          />
        )}
      </div>

      <StatusBar
        localTools={localTools}
        providerSettings={providerSettings}
        workflow={workflow}
        gitInfo={gitInfo}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <SettingsModal
        key={settingsOpen ? "open" : "closed"}
        open={settingsOpen}
        settings={providerSettings}
        localTools={localTools}
        blueprints={blueprints}
        workflow={workflow}
        onClose={() => setSettingsOpen(false)}
        onSave={saveSettings}
        onRefreshTools={refreshTools}
      />

      <NewProjectModal
        open={newProjectOpen}
        defaultFolder={activeProject?.folderPath ?? "."}
        onClose={() => setNewProjectOpen(false)}
        onCreate={createProject}
      />

      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </div>
  );
}

export default App;
