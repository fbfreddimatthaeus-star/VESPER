import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isTauriRuntime, tauriInvoke } from "./useVesper";
import type {
  AgentBlueprint,
  AgentCardReply,
  CanvasCard,
  CanvasViewport,
  CardKind,
  FlowEdge,
  FocusLayout,
  LocalToolsStatus,
  ProjectGitInfo,
  ProjectItem,
  ProviderSettings,
  TerminalCommandResult,
  WorkspaceState,
  WorkspaceView,
} from "../types/vesper";

const LOCAL_STORAGE_WS_KEY = "vesper.workspace.v2";
const LOCAL_STORAGE_SETTINGS_KEY = "vesper.settings.v2";

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
}

export function createDefaultProviderSettings(): ProviderSettings {
  return {
    providers: [
      {
        id: "ollama",
        name: "Ollama (Lokal)",
        kind: "open_ai_http",
        endpoint: "http://localhost:11434/v1",
        api_key: "",
        model_id: "llama3.2",
        cli_command: "",
        cli_args: [],
        enabled: true,
        token_budget: 500000,
        tokens_used: 0,
      },
      {
        id: "lm_studio",
        name: "LM Studio",
        kind: "open_ai_http",
        endpoint: "http://localhost:1234/v1",
        api_key: "",
        model_id: "local-model",
        cli_command: "",
        cli_args: [],
        enabled: false,
        token_budget: 500000,
        tokens_used: 0,
      },
      {
        id: "openai",
        name: "OpenAI",
        kind: "open_ai_http",
        endpoint: "https://api.openai.com/v1",
        api_key: "",
        model_id: "gpt-4o-mini",
        cli_command: "",
        cli_args: [],
        enabled: false,
        token_budget: 250000,
        tokens_used: 0,
      },
      {
        id: "anthropic",
        name: "Anthropic (Claude API)",
        kind: "anthropic",
        endpoint: "https://api.anthropic.com",
        api_key: "",
        model_id: "claude-sonnet-4-20250514",
        cli_command: "",
        cli_args: [],
        enabled: false,
        token_budget: 250000,
        tokens_used: 0,
      },
      {
        id: "openrouter",
        name: "OpenRouter",
        kind: "open_ai_http",
        endpoint: "https://openrouter.ai/api/v1",
        api_key: "",
        model_id: "anthropic/claude-sonnet-4",
        cli_command: "",
        cli_args: [],
        enabled: false,
        token_budget: 250000,
        tokens_used: 0,
      },
      {
        id: "claude_cli",
        name: "Claude Code CLI",
        kind: "cli_pty",
        endpoint: "",
        api_key: "",
        model_id: "claude-code",
        cli_command: "claude",
        cli_args: ["-p", "{{prompt}}"],
        enabled: true,
        token_budget: 200000,
        tokens_used: 0,
      },
      {
        id: "codex_cli",
        name: "Codex CLI",
        kind: "cli_pty",
        endpoint: "",
        api_key: "",
        model_id: "codex-cli",
        cli_command: "codex",
        cli_args: ["exec", "{{prompt}}"],
        enabled: true,
        token_budget: 200000,
        tokens_used: 0,
      },
      {
        id: "gemini_cli",
        name: "Gemini CLI",
        kind: "cli_pty",
        endpoint: "",
        api_key: "",
        model_id: "gemini-cli",
        cli_command: "gemini",
        cli_args: ["-p", "{{prompt}}"],
        enabled: true,
        token_budget: 200000,
        tokens_used: 0,
      },
    ],
    front_desk_provider_id: "ollama",
    orchestrator_provider_id: "ollama",
  };
}

export function createCardTemplate(
  kind: CardKind,
  x: number,
  y: number,
  providerId = "ollama"
): CanvasCard {
  const id = uid("card");
  if (kind === "orchestrator") {
    return {
      id,
      kind,
      title: "VESPER Front-Desk & Orchestrator",
      x,
      y,
      width: 430,
      height: 490,
      providerId,
      mode: "builder",
      messages: [],
      steps: [],
      checklist: [],
      noteText: "",
      terminalLines: [],
      status: "idle",
    };
  }
  if (kind === "agent_chat") {
    return {
      id,
      kind,
      title: "Agent Chat",
      x,
      y,
      width: 420,
      height: 490,
      providerId,
      mode: "builder",
      messages: [
        {
          id: uid("msg"),
          role: "system",
          content:
            "Bereit. Wähle oben jederzeit ein Modell oder CLI-Tool (Claude, Codex, Gemini, Ollama, OpenAI, Anthropic) und wechsle nahtlos im selben Verlauf.",
          timestamp: new Date().toISOString(),
        },
      ],
      steps: [],
      checklist: [],
      noteText: "",
      terminalLines: [],
      status: "idle",
    };
  }
  if (kind === "terminal") {
    return {
      id,
      kind,
      title: "Terminal (ConPTY)",
      x,
      y,
      width: 340,
      height: 245,
      providerId: "claude_cli",
      mode: "builder",
      messages: [],
      steps: [],
      checklist: [],
      noteText: "",
      terminalLines: [
        "VESPER Shell bereit. Jede Ausführung durchläuft das deterministische Approval-Gate.",
      ],
      pendingCommand: null,
      status: "idle",
    };
  }
  return {
    id,
    kind: "note",
    title: "Live Card / Notizen",
    x,
    y,
    width: 340,
    height: 225,
    providerId,
    mode: "builder",
    messages: [],
    steps: [],
    checklist: [
      { id: uid("chk"), text: "Ollama oder API-Key in Settings verbinden", done: false },
      { id: uid("chk"), text: "Ersten Agent-Flow auf dem Canvas verknüpfen", done: false },
    ],
    noteMode: "checklist",
    noteText: "## Projekt-Notizen\n\n- Rechtsklick oder Tool-Rail nutzt Zoom/Pan.\n- Mit dem Link-Button Cards als Flow verbinden.",
    terminalLines: [],
    status: "idle",
  };
}

function createInitialWorkspace(homeDir: string): WorkspaceState {
  const projId = "proj-vesper";
  const canvasId = "view-canvas-main";
  const focusId = "view-focus-main";

  const orchCard = createCardTemplate("orchestrator", 70, 60, "ollama");
  const agentCard = createCardTemplate("agent_chat", 550, 60, "ollama");
  const noteCard = createCardTemplate("note", 1020, 60, "ollama");
  const termCard = createCardTemplate("terminal", 1020, 315, "ollama");

  const defaultEdge: FlowEdge = {
    id: uid("edge"),
    fromCardId: orchCard.id,
    toCardId: agentCard.id,
    label: "Flow",
    animated: false,
  };

  return {
    projects: [
      {
        id: projId,
        name: "VESPER Workspace",
        folderPath: homeDir || ".",
        collapsed: false,
      },
    ],
    views: [
      {
        id: canvasId,
        projectId: projId,
        name: "Main Canvas",
        kind: "canvas",
        viewport: { x: 0, y: 0, zoom: 0.9 },
        cards: [orchCard, agentCard, noteCard, termCard],
        edges: [defaultEdge],
      },
      {
        id: focusId,
        projectId: projId,
        name: "Focus - Front-Desk",
        kind: "focus",
        focusLayout: "frontdesk",
        viewport: { x: 0, y: 0, zoom: 1 },
        cards: [],
        edges: [],
      },
    ],
    openTabIds: [canvasId, focusId],
    activeViewId: canvasId,
  };
}

export function useWorkspace() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() =>
    createInitialWorkspace(".")
  );
  const [providerSettings, setProviderSettings] = useState<ProviderSettings>(() =>
    createDefaultProviderSettings()
  );
  const [localTools, setLocalTools] = useState<LocalToolsStatus>({
    clis: [],
    ollama_online: false,
    ollama_models: [],
  });
  const [blueprints, setBlueprints] = useState<AgentBlueprint[]>([]);
  const [gitInfo, setGitInfo] = useState<ProjectGitInfo>({
    is_git_repo: false,
    branch: null,
    changed_files: [],
  });
  const [loaded, setLoaded] = useState(false);

  const pastRef = useRef<WorkspaceState[]>([]);
  const futureRef = useRef<WorkspaceState[]>([]);
  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);
  const saveTimerRef = useRef<number | null>(null);

  const activeView: WorkspaceView | undefined = useMemo(
    () =>
      workspace.views.find((v) => v.id === workspace.activeViewId) ??
      workspace.views[0],
    [workspace]
  );

  const activeProject: ProjectItem | undefined = useMemo(() => {
    if (activeView) {
      return (
        workspace.projects.find((p) => p.id === activeView.projectId) ??
        workspace.projects[0]
      );
    }
    return workspace.projects[0];
  }, [workspace, activeView]);

  const schedulePersistWorkspace = useCallback((next: WorkspaceState) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      const json = JSON.stringify(next);
      if (isTauriRuntime()) {
        tauriInvoke("save_workspace_state", { stateJson: json }).catch(() => {});
      } else {
        try {
          localStorage.setItem(LOCAL_STORAGE_WS_KEY, json);
        } catch {
          // ignore quota issues
        }
      }
    }, 300);
  }, []);

  const updateWorkspace = useCallback(
    (updater: (prev: WorkspaceState) => WorkspaceState, recordUndo = true) => {
      setWorkspace((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        if (recordUndo) {
          pastRef.current = [...pastRef.current.slice(-29), prev];
          futureRef.current = [];
          setUndoCount(pastRef.current.length);
          setRedoCount(0);
        }
        schedulePersistWorkspace(next);
        return next;
      });
    },
    [schedulePersistWorkspace]
  );

  const pushUndoSnapshot = useCallback((snapshot: WorkspaceState) => {
    pastRef.current = [...pastRef.current.slice(-29), snapshot];
    futureRef.current = [];
    setUndoCount(pastRef.current.length);
    setRedoCount(0);
  }, []);

  const undo = useCallback(() => {
    if (pastRef.current.length === 0) return;
    setWorkspace((curr) => {
      const previous = pastRef.current[pastRef.current.length - 1];
      pastRef.current = pastRef.current.slice(0, -1);
      futureRef.current = [curr, ...futureRef.current.slice(0, 29)];
      setUndoCount(pastRef.current.length);
      setRedoCount(futureRef.current.length);
      schedulePersistWorkspace(previous);
      return previous;
    });
  }, [schedulePersistWorkspace]);

  const redo = useCallback(() => {
    if (futureRef.current.length === 0) return;
    setWorkspace((curr) => {
      const next = futureRef.current[0];
      futureRef.current = futureRef.current.slice(1);
      pastRef.current = [...pastRef.current.slice(-29), curr];
      setUndoCount(pastRef.current.length);
      setRedoCount(futureRef.current.length);
      schedulePersistWorkspace(next);
      return next;
    });
  }, [schedulePersistWorkspace]);

  const refreshGitInfo = useCallback(async (folderPath: string) => {
    if (!isTauriRuntime() || !folderPath) return;
    try {
      const info = await tauriInvoke<ProjectGitInfo>("get_project_git_info", {
        folderPath,
      });
      setGitInfo(info);
    } catch {
      setGitInfo({ is_git_repo: false, branch: null, changed_files: [] });
    }
  }, []);

  const refreshTools = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const [tools, bps] = await Promise.all([
        tauriInvoke<LocalToolsStatus>("detect_local_tools"),
        tauriInvoke<AgentBlueprint[]>("list_blueprints"),
      ]);
      setLocalTools(tools);
      setBlueprints(bps);
    } catch {
      // ignore transient errors
    }
  }, []);

  // Load workspace + provider settings + live card output events on mount
  useEffect(() => {
    let unlistenCardOutput: (() => void) | undefined;

    (async () => {
      if (isTauriRuntime()) {
        try {
          const homeDir = await tauriInvoke<string>("get_default_home_dir");
          const savedWs = await tauriInvoke<string | null>("load_workspace_state");
          if (savedWs) {
            const parsed = JSON.parse(savedWs) as WorkspaceState;
            if (parsed.projects?.length > 0 && parsed.views?.length > 0) {
              setWorkspace(parsed);
            } else {
              setWorkspace(createInitialWorkspace(homeDir));
            }
          } else {
            setWorkspace(createInitialWorkspace(homeDir));
          }

          const settings = await tauriInvoke<ProviderSettings>(
            "load_provider_settings"
          );
          setProviderSettings(settings);
        } catch {
          // keep fallback state
        }

        const { listen } = await import("@tauri-apps/api/event");
        unlistenCardOutput = await listen<{ card_id: string; chunk: string }>(
          "vesper://card-output",
          (ev) => {
            const { card_id, chunk } = ev.payload;
            if (!chunk) return;
            setWorkspace((prev) => {
              const nextViews = prev.views.map((view) => {
                const idx = view.cards.findIndex((c) => c.id === card_id);
                if (idx === -1) return view;
                const card = view.cards[idx];
                const nextCards = [...view.cards];
                if (card.kind === "terminal") {
                  const lines = [...card.terminalLines, chunk];
                  nextCards[idx] = { ...card, terminalLines: lines.slice(-300) };
                } else {
                  const steps = [...card.steps];
                  if (steps.length > 0 && steps[steps.length - 1].status === "running") {
                    const last = steps[steps.length - 1];
                    steps[steps.length - 1] = {
                      ...last,
                      detail: (last.detail + chunk).slice(-4000),
                    };
                  } else {
                    steps.push({
                      id: uid("stp"),
                      title: "Live CLI Stream",
                      detail: chunk,
                      status: "running",
                      timestamp: new Date().toISOString(),
                    });
                  }
                  nextCards[idx] = { ...card, steps };
                }
                return { ...view, cards: nextCards };
              });
              return { ...prev, views: nextViews };
            });
          }
        );

        await refreshTools();
      } else {
        try {
          const rawWs = localStorage.getItem(LOCAL_STORAGE_WS_KEY);
          if (rawWs) {
            const parsed = JSON.parse(rawWs) as WorkspaceState;
            if (parsed.projects?.length > 0 && parsed.views?.length > 0) {
              setWorkspace(parsed);
            }
          }
          const rawSettings = localStorage.getItem(LOCAL_STORAGE_SETTINGS_KEY);
          if (rawSettings) {
            setProviderSettings(JSON.parse(rawSettings) as ProviderSettings);
          }
        } catch {
          // ignore
        }
      }
      setLoaded(true);
    })();

    return () => {
      unlistenCardOutput?.();
    };
  }, [refreshTools]);

  useEffect(() => {
    if (activeProject?.folderPath) {
      refreshGitInfo(activeProject.folderPath);
    }
  }, [activeProject?.folderPath, refreshGitInfo]);

  const saveSettings = useCallback(
    async (next: ProviderSettings) => {
      setProviderSettings(next);
      if (isTauriRuntime()) {
        await tauriInvoke("save_provider_settings", { settings: next });
        await refreshTools();
      } else {
        localStorage.setItem(LOCAL_STORAGE_SETTINGS_KEY, JSON.stringify(next));
      }
    },
    [refreshTools]
  );

  const selectView = useCallback(
    (viewId: string) => {
      updateWorkspace((prev) => {
        const openTabIds = prev.openTabIds.includes(viewId)
          ? prev.openTabIds
          : [...prev.openTabIds, viewId];
        return { ...prev, openTabIds, activeViewId: viewId };
      }, false);
    },
    [updateWorkspace]
  );

  const closeTab = useCallback(
    (viewId: string) => {
      updateWorkspace((prev) => {
        const nextTabs = prev.openTabIds.filter((id) => id !== viewId);
        let nextActive = prev.activeViewId;
        if (nextActive === viewId) {
          nextActive = nextTabs[nextTabs.length - 1] ?? prev.views[0]?.id ?? "";
        }
        return {
          ...prev,
          openTabIds: nextTabs.length > 0 ? nextTabs : nextActive ? [nextActive] : [],
          activeViewId: nextActive,
        };
      }, false);
    },
    [updateWorkspace]
  );

  const createProject = useCallback(
    (name: string, folderPath: string) => {
      const projId = uid("proj");
      const canvasId = uid("view");
      const focusId = uid("focus");
      const orch = createCardTemplate(
        "orchestrator",
        70,
        60,
        providerSettings.front_desk_provider_id
      );
      const chat = createCardTemplate(
        "agent_chat",
        550,
        60,
        providerSettings.orchestrator_provider_id
      );
      const edge: FlowEdge = {
        id: uid("edge"),
        fromCardId: orch.id,
        toCardId: chat.id,
        label: "Flow",
      };
      const canvasView: WorkspaceView = {
        id: canvasId,
        projectId: projId,
        name,
        kind: "canvas",
        viewport: { x: 0, y: 0, zoom: 0.9 },
        cards: [orch, chat],
        edges: [edge],
      };
      const focusView: WorkspaceView = {
        id: focusId,
        projectId: projId,
        name: "Focus - Front-Desk",
        kind: "focus",
        focusLayout: "frontdesk",
        viewport: { x: 0, y: 0, zoom: 1 },
        cards: [],
        edges: [],
      };
      updateWorkspace((prev) => ({
        ...prev,
        projects: [...prev.projects, { id: projId, name, folderPath, collapsed: false }],
        views: [...prev.views, canvasView, focusView],
        openTabIds: [...prev.openTabIds, canvasId],
        activeViewId: canvasId,
      }));
    },
    [providerSettings, updateWorkspace]
  );

  const toggleProjectCollapsed = useCallback(
    (projectId: string) => {
      updateWorkspace(
        (prev) => ({
          ...prev,
          projects: prev.projects.map((p) =>
            p.id === projectId ? { ...p, collapsed: !p.collapsed } : p
          ),
        }),
        false
      );
    },
    [updateWorkspace]
  );

  const collapseAllProjects = useCallback(() => {
    updateWorkspace((prev) => {
      const anyOpen = prev.projects.some((p) => !p.collapsed);
      return {
        ...prev,
        projects: prev.projects.map((p) => ({ ...p, collapsed: anyOpen })),
      };
    }, false);
  }, [updateWorkspace]);

  const createView = useCallback(
    (projectId: string, kind: "canvas" | "focus", name?: string) => {
      const id = uid(kind === "canvas" ? "view" : "focus");
      const newView: WorkspaceView = {
        id,
        projectId,
        name:
          name ??
          (kind === "canvas" ? "Canvas" : "Focus - Agents"),
        kind,
        focusLayout: kind === "focus" ? "tiles" : undefined,
        viewport: { x: 0, y: 0, zoom: 0.95 },
        cards:
          kind === "canvas"
            ? [
                createCardTemplate(
                  "agent_chat",
                  120,
                  80,
                  providerSettings.front_desk_provider_id
                ),
              ]
            : [],
        edges: [],
      };
      updateWorkspace((prev) => ({
        ...prev,
        views: [...prev.views, newView],
        openTabIds: [...prev.openTabIds, id],
        activeViewId: id,
      }));
    },
    [providerSettings.front_desk_provider_id, updateWorkspace]
  );

  const setFocusLayout = useCallback(
    (viewId: string, focusLayout: FocusLayout) => {
      updateWorkspace((prev) => ({
        ...prev,
        views: prev.views.map((v) =>
          v.id === viewId ? { ...v, focusLayout } : v
        ),
      }));
    },
    [updateWorkspace]
  );

  const setViewport = useCallback(
    (viewId: string, viewport: CanvasViewport, recordUndo = false) => {
      updateWorkspace(
        (prev) => ({
          ...prev,
          views: prev.views.map((v) =>
            v.id === viewId ? { ...v, viewport } : v
          ),
        }),
        recordUndo
      );
    },
    [updateWorkspace]
  );

  const addCardToView = useCallback(
    (viewId: string, kind: CardKind, x?: number, y?: number) => {
      updateWorkspace((prev) => {
        const view = prev.views.find((v) => v.id === viewId);
        if (!view) return prev;
        const offset = (view.cards.length % 5) * 42;
        const cardX = x ?? Math.round((160 - view.viewport.x) / view.viewport.zoom + offset);
        const cardY = y ?? Math.round((90 - view.viewport.y) / view.viewport.zoom + offset);
        const defaultProv =
          kind === "orchestrator"
            ? providerSettings.front_desk_provider_id
            : providerSettings.orchestrator_provider_id;
        const card = createCardTemplate(kind, cardX, cardY, defaultProv);
        return {
          ...prev,
          views: prev.views.map((v) =>
            v.id === viewId ? { ...v, cards: [...v.cards, card] } : v
          ),
        };
      });
    },
    [providerSettings, updateWorkspace]
  );

  const updateCard = useCallback(
    (
      viewId: string,
      cardId: string,
      patch: Partial<CanvasCard> | ((c: CanvasCard) => CanvasCard),
      recordUndo = true
    ) => {
      updateWorkspace(
        (prev) => ({
          ...prev,
          views: prev.views.map((v) => {
            if (v.id !== viewId) return v;
            return {
              ...v,
              cards: v.cards.map((c) => {
                if (c.id !== cardId) return c;
                return typeof patch === "function" ? patch(c) : { ...c, ...patch };
              }),
            };
          }),
        }),
        recordUndo
      );
    },
    [updateWorkspace]
  );

  const removeCard = useCallback(
    (viewId: string, cardId: string) => {
      updateWorkspace((prev) => ({
        ...prev,
        views: prev.views.map((v) =>
          v.id === viewId
            ? {
                ...v,
                cards: v.cards.filter((c) => c.id !== cardId),
                edges: v.edges.filter(
                  (e) => e.fromCardId !== cardId && e.toCardId !== cardId
                ),
              }
            : v
        ),
      }));
    },
    [updateWorkspace]
  );

  const addFlowEdge = useCallback(
    (viewId: string, fromCardId: string, toCardId: string) => {
      if (fromCardId === toCardId) return;
      updateWorkspace((prev) => ({
        ...prev,
        views: prev.views.map((v) => {
          if (v.id !== viewId) return v;
          const exists = v.edges.some(
            (e) => e.fromCardId === fromCardId && e.toCardId === toCardId
          );
          if (exists) return v;
          return {
            ...v,
            edges: [
              ...v.edges,
              { id: uid("edge"), fromCardId, toCardId, label: "Flow" },
            ],
          };
        }),
      }));
    },
    [updateWorkspace]
  );

  const removeFlowEdge = useCallback(
    (viewId: string, edgeId: string) => {
      updateWorkspace((prev) => ({
        ...prev,
        views: prev.views.map((v) =>
          v.id === viewId
            ? { ...v, edges: v.edges.filter((e) => e.id !== edgeId) }
            : v
        ),
      }));
    },
    [updateWorkspace]
  );

  const sendCardMessage = useCallback(
    async (viewId: string, cardId: string, userText: string) => {
      const trimmed = userText.trim();
      if (!trimmed) return;

      const view = workspace.views.find((v) => v.id === viewId);
      const card = view?.cards.find((c) => c.id === cardId);
      if (!view || !card) return;
      const proj =
        workspace.projects.find((p) => p.id === view.projectId) ?? activeProject;
      const folderPath = proj?.folderPath ?? ".";

      const userMsg = {
        id: uid("msg"),
        role: "user" as const,
        content: trimmed,
        timestamp: new Date().toISOString(),
      };
      const stepId = uid("stp");
      const prov = providerSettings.providers.find((p) => p.id === card.providerId);

      const history = [...card.messages, userMsg]
        .filter((m) => m.role === "user" || m.role === "assistant")
        .map((m) => ({ role: m.role, content: m.content }));

      updateCard(
        viewId,
        cardId,
        (c) => ({
          ...c,
          status: "running",
          messages: [...c.messages, userMsg],
          steps: [
            ...c.steps,
            {
              id: stepId,
              title: `${prov?.name ?? c.providerId} · ${c.modelOverride || prov?.model_id || "default"}`,
              detail: c.mode === "look_only" ? "Look-Only Analyse läuft..." : "Anfrage läuft...",
              status: "running",
              timestamp: new Date().toISOString(),
            },
          ],
        }),
        false
      );

      try {
        if (!isTauriRuntime()) {
          throw new Error(
            "Tauri-Desktop-Runtime nicht aktiv. Bitte starte VESPER als Desktop-App."
          );
        }
        const reply = await tauriInvoke<AgentCardReply>("send_agent_card_message", {
          cardId,
          providerId: card.providerId,
          modelOverride: card.modelOverride || null,
          mode: card.mode,
          folderPath,
          messages: history,
        });

        updateCard(
          viewId,
          cardId,
          (c) => ({
            ...c,
            status: "done",
            messages: [
              ...c.messages,
              {
                id: uid("msg"),
                role: "assistant",
                content: reply.content,
                providerName: reply.provider_name,
                modelId: reply.model_id,
                tokensUsed: reply.tokens_used,
                durationMs: reply.duration_ms,
                timestamp: new Date().toISOString(),
              },
            ],
            steps: c.steps.map((s) =>
              s.id === stepId
                ? {
                    ...s,
                    status: "done",
                    detail: `${s.detail}\nAbgeschlossen in ${(reply.duration_ms / 1000).toFixed(1)}s (${reply.tokens_used} Tokens)`,
                  }
                : s
            ),
          }),
          false
        );

        const refreshed = await tauriInvoke<ProviderSettings>(
          "load_provider_settings"
        );
        setProviderSettings(refreshed);
        await refreshGitInfo(folderPath);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        updateCard(
          viewId,
          cardId,
          (c) => ({
            ...c,
            status: "error",
            messages: [
              ...c.messages,
              {
                id: uid("msg"),
                role: "system",
                content: `Fehler (${prov?.name ?? card.providerId}): ${msg}`,
                timestamp: new Date().toISOString(),
              },
            ],
            steps: c.steps.map((s) =>
              s.id === stepId ? { ...s, status: "error", detail: msg } : s
            ),
          }),
          false
        );
      }
    },
    [workspace, activeProject, providerSettings, updateCard, refreshGitInfo]
  );

  const forwardFlowToLinkedCards = useCallback(
    async (viewId: string, sourceCardId: string, text: string) => {
      const view = workspace.views.find((v) => v.id === viewId);
      if (!view || !text.trim()) return;
      const targets = view.edges
        .filter((e) => e.fromCardId === sourceCardId)
        .map((e) => e.toCardId);
      for (const targetId of targets) {
        const target = view.cards.find((c) => c.id === targetId);
        if (target && target.kind === "agent_chat") {
          await sendCardMessage(viewId, targetId, text);
        } else if (target && target.kind === "note") {
          updateCard(viewId, targetId, (c) => ({
            ...c,
            noteText: `${c.noteText}\n\n---\n${text}`.trim(),
          }));
        }
      }
    },
    [workspace.views, sendCardMessage, updateCard]
  );

  const runCardTerminal = useCallback(
    async (viewId: string, cardId: string, command: string, approved: boolean) => {
      const trimmed = command.trim();
      if (!trimmed) return;
      const view = workspace.views.find((v) => v.id === viewId);
      const proj =
        workspace.projects.find((p) => p.id === view?.projectId) ?? activeProject;
      const folderPath = proj?.folderPath ?? ".";

      if (!isTauriRuntime()) {
        updateCard(viewId, cardId, (c) => ({
          ...c,
          terminalLines: [
            ...c.terminalLines,
            `$ ${trimmed}`,
            "[Hinweis] Terminal-Ausführung erfordert die Desktop-App.",
          ],
        }));
        return;
      }

      if (approved) {
        updateCard(
          viewId,
          cardId,
          (c) => ({
            ...c,
            status: "running",
            pendingCommand: null,
            terminalLines: [...c.terminalLines, `$ ${trimmed}`],
          }),
          false
        );
      }

      try {
        const res = await tauriInvoke<TerminalCommandResult>("run_terminal_command", {
          cardId,
          folderPath,
          command: trimmed,
          approved,
        });

        if (res.requires_approval) {
          updateCard(
            viewId,
            cardId,
            (c) => ({
              ...c,
              status: "waiting",
              pendingCommand: trimmed,
              terminalLines: [
                ...c.terminalLines,
                `[Approval Gate] Freigabe erforderlich: ${trimmed}`,
              ],
            }),
            false
          );
          return;
        }

        updateCard(
          viewId,
          cardId,
          (c) => ({
            ...c,
            status: res.success ? "done" : "error",
            pendingCommand: null,
            terminalLines: res.success
              ? [...c.terminalLines, "[Exit 0] Fertig."]
              : [...c.terminalLines, "[Exit != 0] Mit Fehler beendet."],
          }),
          false
        );
        await refreshGitInfo(folderPath);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        updateCard(
          viewId,
          cardId,
          (c) => ({
            ...c,
            status: "error",
            pendingCommand: null,
            terminalLines: [...c.terminalLines, `[Fehler] ${msg}`],
          }),
          false
        );
      }
    },
    [workspace.views, workspace.projects, activeProject, updateCard, refreshGitInfo]
  );

  const undoGitChanges = useCallback(
    async (folderPath: string): Promise<string> => {
      if (!isTauriRuntime()) return "Nur in Desktop-App verfügbar.";
      const res = await tauriInvoke<string>("git_undo_changes", { folderPath });
      await refreshGitInfo(folderPath);
      return res;
    },
    [refreshGitInfo]
  );

  return {
    loaded,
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
    refreshGitInfo,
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
  };
}
