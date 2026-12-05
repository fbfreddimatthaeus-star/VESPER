import { useCallback, useEffect, useState } from "react";
import type { ChatEntry, EventMessage, WorkflowState } from "../types/vesper";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function tauriInvoke<T>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export function useVesper() {
  const [workflow, setWorkflow] = useState<WorkflowState | null>(null);
  const [events, setEvents] = useState<EventMessage[]>([]);
  const [workerLogs, setWorkerLogs] = useState<Record<string, string[]>>({});
  const [chat, setChat] = useState<ChatEntry[]>([
    {
      id: "welcome",
      role: "frontdesk",
      text: "VESPER Front-Desk bereit. Beschreibe ein Ziel — der Orchestrator zerlegt es in Tasks, prüft Limits und startet isolierte Worker.",
      timestamp: new Date().toISOString(),
    },
  ]);
  const [busy, setBusy] = useState(false);

  const appendEventsToState = useCallback((incoming: EventMessage[]) => {
    setEvents((prev) => {
      const seen = new Set(prev.map((e) => e.event_id));
      const next = [...prev];
      for (const ev of incoming) {
        if (!seen.has(ev.event_id)) {
          next.push(ev);
          seen.add(ev.event_id);
        }
      }
      return next;
    });

    for (const ev of incoming) {
      const p = ev.payload;
      if (p.type === "WorkerOutputChunk") {
        setWorkerLogs((prev) => ({
          ...prev,
          [p.task_id]: [...(prev[p.task_id] ?? []), p.chunk],
        }));
      } else if (p.type === "FrontDeskReply") {
        setChat((prev) =>
          prev.some((m) => m.id === ev.event_id)
            ? prev
            : [
                ...prev,
                {
                  id: ev.event_id,
                  role: "frontdesk",
                  text: p.text,
                  timestamp: ev.timestamp,
                },
              ]
        );
      } else if (p.type === "ApprovalRequested") {
        setChat((prev) =>
          prev.some((m) => m.id === ev.event_id)
            ? prev
            : [
                ...prev,
                {
                  id: ev.event_id,
                  role: "system",
                  text: `Freigabe erforderlich (${p.capability}): ${p.detail}`,
                  timestamp: ev.timestamp,
                },
              ]
        );
      } else if (p.type === "TaskCompleted") {
        setChat((prev) =>
          prev.some((m) => m.id === ev.event_id)
            ? prev
            : [
                ...prev,
                {
                  id: ev.event_id,
                  role: "frontdesk",
                  text: `Abgeschlossen: ${p.summary}`,
                  timestamp: ev.timestamp,
                },
              ]
        );
      }
    }
  }, []);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | undefined;

    (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      unlisten = await listen<EventMessage>("vesper://event", (event) => {
        appendEventsToState([event.payload]);
      });

      const list = await tauriInvoke<WorkflowState[]>("list_workflows");
      if (list.length > 0) {
        setWorkflow(list[0]);
        const evs = await tauriInvoke<EventMessage[]>("get_workflow_events", {
          workflowId: list[0].id,
        });
        appendEventsToState(evs);
      }
    })();

    return () => {
      unlisten?.();
    };
  }, [appendEventsToState]);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      setBusy(true);
      setChat((prev) => [
        ...prev,
        {
          id: `usr-${Date.now()}`,
          role: "user",
          text: trimmed,
          timestamp: new Date().toISOString(),
        },
      ]);

      try {
        if (!isTauriRuntime()) {
          setChat((prev) => [
            ...prev,
            {
              id: `sys-${Date.now()}`,
              role: "system",
              text: "Tauri-Desktop-Runtime nicht erkannt. Bitte starte VESPER als Desktop-App.",
              timestamp: new Date().toISOString(),
            },
          ]);
          return;
        }

        const activeId =
          workflow && workflow.status !== "Completed" ? workflow.id : null;
        const nextWf = await tauriInvoke<WorkflowState>("send_user_message", {
          activeWorkflowId: activeId,
          text: trimmed,
        });
        setWorkflow(nextWf);
        const evs = await tauriInvoke<EventMessage[]>("get_workflow_events", {
          workflowId: nextWf.id,
        });
        appendEventsToState(evs);
      } catch (err) {
        setChat((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "system",
            text: `Fehler: ${err instanceof Error ? err.message : String(err)}`,
            timestamp: new Date().toISOString(),
          },
        ]);
      } finally {
        setBusy(false);
      }
    },
    [workflow, appendEventsToState]
  );

  const approveTask = useCallback(
    async (taskId: string, approved: boolean, reason?: string) => {
      if (!workflow || !isTauriRuntime()) return;
      setBusy(true);
      try {
        const nextWf = await tauriInvoke<WorkflowState>("approve_task", {
          workflowId: workflow.id,
          taskId,
          approved,
          reason: reason ?? null,
        });
        setWorkflow(nextWf);
        const evs = await tauriInvoke<EventMessage[]>("get_workflow_events", {
          workflowId: nextWf.id,
        });
        appendEventsToState(evs);
      } finally {
        setBusy(false);
      }
    },
    [workflow, appendEventsToState]
  );

  const togglePause = useCallback(async () => {
    if (!workflow || !isTauriRuntime()) return;
    const nextPaused = workflow.status !== "Paused";
    const nextWf = await tauriInvoke<WorkflowState>("set_workflow_paused", {
      workflowId: workflow.id,
      paused: nextPaused,
    });
    setWorkflow(nextWf);
  }, [workflow]);

  return {
    workflow,
    events,
    workerLogs,
    chat,
    busy,
    sendMessage,
    approveTask,
    togglePause,
  };
}
