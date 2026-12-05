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
