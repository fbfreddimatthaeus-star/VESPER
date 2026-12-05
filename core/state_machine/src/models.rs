use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::Path;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AgentTier {
    FrontDesk,
    Orchestrator,
    Worker,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AdapterType {
    LlmHttp,
    PtyCli,
    Mock,
    Mcp,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelConfig {
    pub provider: String,
    pub model_id: String,
    pub endpoint: Option<String>,
    pub temperature: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BudgetConfig {
    pub max_turns: u32,
    pub max_tokens: u64,
    pub timeout_seconds: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentBlueprint {
    pub id: String,
    pub name: String,
    pub tier: AgentTier,
    pub adapter_type: AdapterType,
    pub model_config: ModelConfig,
    pub capabilities: Vec<String>,
    pub requires_approval_for: Vec<String>,
    pub budget: BudgetConfig,
    pub system_prompt_template: String,
}

impl AgentBlueprint {
    pub fn load_from_dir(dir: &Path) -> Result<BTreeMap<String, AgentBlueprint>, String> {
        let mut map = BTreeMap::new();
        let entries = std::fs::read_dir(dir)
            .map_err(|e| format!("Failed to read blueprints dir {}: {e}", dir.display()))?;
        for entry in entries {
            let entry = entry.map_err(|e| format!("Dir entry error: {e}"))?;
            let path = entry.path();
            if path.extension().and_then(|s| s.to_str()) == Some("json") {
                let raw = std::fs::read_to_string(&path)
                    .map_err(|e| format!("Failed to read {}: {e}", path.display()))?;
                let bp: AgentBlueprint = serde_json::from_str(&raw)
                    .map_err(|e| format!("Invalid blueprint JSON {}: {e}", path.display()))?;
                map.insert(bp.id.clone(), bp);
            }
        }
        Ok(map)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TaskStatus {
    Queued,
    Running,
    Review,
    Blocked,
    Done,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum BlockReason {
    AwaitingApproval {
        action: String,
        summary: String,
        requested_at: DateTime<Utc>,
    },
    BudgetExceeded {
        reason: String,
    },
    PausedByUser,
    Cancelled {
        reason: String,
    },
    Failed {
        error: String,
    },
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct TaskUsage {
    pub turns_used: u32,
    pub tokens_used: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskNode {
    pub id: String,
    pub workflow_id: String,
    pub title: String,
    pub description: String,
    pub assigned_blueprint_id: String,
    pub assigned_worker_id: Option<String>,
    pub dependencies: Vec<String>,
    pub status: TaskStatus,
    pub block_reason: Option<BlockReason>,
    pub context_files: Vec<String>,
    pub usage: TaskUsage,
    pub result_summary: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum WorkflowStatus {
    Planning,
    Running,
    Paused,
    Completed,
    Blocked,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GlobalBudget {
    pub max_turns: u32,
    pub turns_used: u32,
    pub max_tokens: u64,
    pub tokens_used: u64,
}

impl Default for GlobalBudget {
    fn default() -> Self {
        Self {
            max_turns: 25,
            turns_used: 0,
            max_tokens: 120_000,
            tokens_used: 0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PrioritySignal {
    pub id: String,
    pub source: AgentTier,
    pub instruction: String,
    pub applied: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkflowState {
    pub id: String,
    pub title: String,
    pub briefing: String,
    pub status: WorkflowStatus,
    pub active_workers: Vec<String>,
    pub spawn_limit: usize,
    pub global_budget: GlobalBudget,
    pub tasks: BTreeMap<String, TaskNode>,
    pub priority_signals: Vec<PrioritySignal>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum EventPayload {
    UserMessage {
        text: String,
    },
    FrontDeskReply {
        text: String,
    },
    BriefingReady {
        title: String,
        briefing: String,
    },
    TaskCreated {
        task_id: String,
        title: String,
        blueprint_id: String,
    },
    WorkerSpawned {
        worker_id: String,
        task_id: String,
        blueprint_id: String,
    },
    WorkerOutputChunk {
        worker_id: String,
        task_id: String,
        chunk: String,
    },
    ApprovalRequested {
        task_id: String,
        capability: String,
        detail: String,
    },
    UserApprovalDecision {
        task_id: String,
        approved: bool,
        reason: Option<String>,
    },
    TaskStateChanged {
        task_id: String,
        from: TaskStatus,
        to: TaskStatus,
        block_reason: Option<BlockReason>,
    },
    TaskCompleted {
        task_id: String,
        summary: String,
    },
    PriorityOverrideSignal {
        signal_id: String,
        instruction: String,
    },
    BudgetWarning {
        scope: String,
        detail: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EventMessage {
    pub event_id: String,
    pub workflow_id: String,
    pub timestamp: DateTime<Utc>,
    pub from_tier: AgentTier,
    pub from_agent_id: String,
    pub to_tier: AgentTier,
    pub payload: EventPayload,
}
