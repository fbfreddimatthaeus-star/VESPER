export type AgentTier = "FrontDesk" | "Orchestrator" | "Worker";

export type TaskStatus = "Queued" | "Running" | "Review" | "Blocked" | "Done";

export type WorkflowStatus =
  | "Planning"
  | "Running"
  | "Paused"
  | "Completed"
  | "Blocked";

export type BlockReason =
  | {
      type: "AwaitingApproval";
      action: string;
      summary: string;
      requested_at: string;
    }
  | { type: "BudgetExceeded"; reason: string }
  | { type: "PausedByUser" }
  | { type: "Cancelled"; reason: string }
  | { type: "Failed"; error: string };

export interface TaskNode {
  id: string;
  workflow_id: string;
  title: string;
  description: string;
  assigned_blueprint_id: string;
  assigned_worker_id: string | null;
  dependencies: string[];
  status: TaskStatus;
  block_reason: BlockReason | null;
  context_files: string[];
  usage: {
    turns_used: number;
    tokens_used: number;
  };
  result_summary: string | null;
  created_at: string;
  updated_at: string;
}

export interface PrioritySignal {
  id: string;
  source: AgentTier;
  instruction: string;
  applied: boolean;
  created_at: string;
}

export interface WorkflowState {
  id: string;
  title: string;
  briefing: string;
  status: WorkflowStatus;
  active_workers: string[];
  spawn_limit: number;
  global_budget: {
    max_turns: number;
    turns_used: number;
    max_tokens: number;
    tokens_used: number;
  };
  tasks: Record<string, TaskNode>;
  priority_signals: PrioritySignal[];
  created_at: string;
}

export interface AgentBlueprint {
  id: string;
  name: string;
  tier: AgentTier;
  adapter_type: "llm_http" | "pty_cli" | "mock" | "mcp";
  model_config: {
    provider: string;
    model_id: string;
    endpoint: string | null;
    temperature: number;
  };
  capabilities: string[];
  requires_approval_for: string[];
  budget: {
    max_turns: number;
    max_tokens: number;
    timeout_seconds: number;
  };
  system_prompt_template: string;
}

export type EventPayload =
  | { type: "UserMessage"; text: string }
  | { type: "FrontDeskReply"; text: string }
  | { type: "BriefingReady"; title: string; briefing: string }
  | { type: "TaskCreated"; task_id: string; title: string; blueprint_id: string }
  | { type: "WorkerSpawned"; worker_id: string; task_id: string; blueprint_id: string }
  | { type: "WorkerOutputChunk"; worker_id: string; task_id: string; chunk: string }
  | { type: "ApprovalRequested"; task_id: string; capability: string; detail: string }
  | { type: "UserApprovalDecision"; task_id: string; approved: boolean; reason: string | null }
  | {
      type: "TaskStateChanged";
      task_id: string;
      from: TaskStatus;
      to: TaskStatus;
      block_reason: BlockReason | null;
    }
  | { type: "TaskCompleted"; task_id: string; summary: string }
  | { type: "PriorityOverrideSignal"; signal_id: string; instruction: string }
  | { type: "BudgetWarning"; scope: string; detail: string };

export interface EventMessage {
  event_id: string;
  workflow_id: string;
  timestamp: string;
  from_tier: AgentTier;
  from_agent_id: string;
  to_tier: AgentTier;
  payload: EventPayload;
}

export interface ChatEntry {
  id: string;
  role: "user" | "frontdesk" | "system";
  text: string;
  timestamp: string;
}

/* ---------------- Workspace / Canvas / Multi-Provider Types ---------------- */

export type CardKind = "orchestrator" | "agent_chat" | "terminal" | "note";
export type AgentMode = "builder" | "look_only";
export type CardStatus = "idle" | "running" | "waiting" | "done" | "error";
export type FocusLayout = "frontdesk" | "tiles" | "stage" | "strip";

export interface CardChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  providerName?: string;
  modelId?: string;
  tokensUsed?: number;
  durationMs?: number;
  timestamp: string;
}

export interface CardStepTrace {
  id: string;
  title: string;
  detail: string;
  status: "running" | "done" | "error";
  timestamp: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface CanvasCard {
  id: string;
  kind: CardKind;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  providerId: string;
  modelOverride?: string;
  mode: AgentMode;
  messages: CardChatMessage[];
  steps: CardStepTrace[];
  checklist: ChecklistItem[];
  noteMode?: "markdown" | "checklist";
  noteText: string;
  terminalLines: string[];
  pendingCommand?: string | null;
  status: CardStatus;
  taskId?: string;
  collapsed?: boolean;
}

export interface FlowEdge {
  id: string;
  fromCardId: string;
  toCardId: string;
  label?: string;
  animated?: boolean;
}

export interface CanvasViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface WorkspaceView {
  id: string;
  projectId: string;
  name: string;
  kind: "canvas" | "focus";
  focusLayout?: FocusLayout;
  viewport: CanvasViewport;
  cards: CanvasCard[];
  edges: FlowEdge[];
}

export interface ProjectItem {
  id: string;
  name: string;
  folderPath: string;
  collapsed?: boolean;
}

export interface WorkspaceState {
  projects: ProjectItem[];
  views: WorkspaceView[];
  openTabIds: string[];
  activeViewId: string;
}

export type ProviderKind = "open_ai_http" | "anthropic" | "cli_pty";

export interface ProviderProfile {
  id: string;
  name: string;
  kind: ProviderKind;
  endpoint: string;
  api_key: string;
  model_id: string;
  cli_command: string;
  cli_args: string[];
  enabled: boolean;
  token_budget: number;
  tokens_used: number;
}

export interface ProviderSettings {
  providers: ProviderProfile[];
  front_desk_provider_id: string;
  orchestrator_provider_id: string;
}

export interface DetectedCli {
  id: string;
  name: string;
  command: string;
  installed: boolean;
}

export interface LocalToolsStatus {
  clis: DetectedCli[];
  ollama_online: boolean;
  ollama_models: string[];
}

export interface ProjectGitInfo {
  is_git_repo: boolean;
  branch: string | null;
  changed_files: string[];
}

export interface AgentCardReply {
  content: string;
  tokens_used: number;
  duration_ms: number;
  provider_name: string;
  model_id: string;
}

export interface TerminalCommandResult {
  requires_approval: boolean;
  output: string;
  success: boolean;
  summary: string;
}
