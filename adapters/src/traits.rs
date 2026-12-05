use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use thiserror::Error;
use tokio::sync::mpsc;
use vesper_state_machine::{AgentBlueprint, TaskNode};

#[derive(Debug, Error)]
pub enum AdapterError {
    #[error("HTTP provider error: {0}")]
    Http(String),
    #[error("PTY execution error: {0}")]
    Pty(String),
    #[error("Configuration error: {0}")]
    Config(String),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LlmMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LlmResponse {
    pub content: String,
    pub tokens_used: u64,
}

#[async_trait]
pub trait LlmProvider: Send + Sync {
    async fn complete(
        &self,
        model_id: &str,
        temperature: f32,
        messages: &[LlmMessage],
    ) -> Result<LlmResponse, AdapterError>;
}

#[derive(Debug, Clone)]
pub struct WorkerExecutionContext {
    pub worker_id: String,
    pub task: TaskNode,
    pub blueprint: AgentBlueprint,
    pub working_dir: PathBuf,
    pub priority_instructions: Vec<String>,
    pub approved_action: Option<String>,
}

#[derive(Debug, Clone)]
pub enum WorkerStepOutcome {
    RequestApproval {
        capability: String,
        summary: String,
    },
    Completed {
        summary: String,
        tokens_used: u64,
    },
    Failed {
        error: String,
    },
}

#[async_trait]
pub trait WorkerAdapter: Send + Sync {
    fn adapter_id(&self) -> &'static str;

    async fn execute_step(
        &self,
        ctx: WorkerExecutionContext,
        output_tx: mpsc::UnboundedSender<String>,
    ) -> Result<WorkerStepOutcome, AdapterError>;
}
