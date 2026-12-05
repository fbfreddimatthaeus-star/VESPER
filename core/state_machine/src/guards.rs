use crate::models::{AgentBlueprint, AgentTier, BlockReason, TaskNode, TaskStatus, WorkflowState};
use crate::transitions::transition_task;
use chrono::Utc;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum StateMachineError {
    #[error("Unauthorized spawn: tier {0:?} is not allowed to spawn workers (only Orchestrator)")]
    UnauthorizedSpawn(AgentTier),

    #[error("Spawn limit reached: {active} active workers (limit {limit})")]
    SpawnLimitExceeded { active: usize, limit: usize },

    #[error("Invalid task transition from {from:?} to {to:?}")]
    InvalidTransition { from: TaskStatus, to: TaskStatus },

    #[error("Budget exceeded ({scope}): {detail}")]
    BudgetExceeded { scope: String, detail: String },

    #[error("Task {0} is not awaiting approval")]
    NotAwaitingApproval(String),

    #[error("Persistence error: {0}")]
    Persistence(String),
}

/// Deterministic invariant: ONLY the Orchestrator tier may spawn workers,
/// and active workers must be strictly below `workflow.spawn_limit`.
pub fn check_spawn_allowed(
    requester_tier: AgentTier,
    workflow: &WorkflowState,
) -> Result<(), StateMachineError> {
    if requester_tier != AgentTier::Orchestrator {
        return Err(StateMachineError::UnauthorizedSpawn(requester_tier));
    }
    if workflow.active_workers.len() >= workflow.spawn_limit {
        return Err(StateMachineError::SpawnLimitExceeded {
            active: workflow.active_workers.len(),
            limit: workflow.spawn_limit,
        });
    }
    Ok(())
}

/// Deterministic invariant: both task-level and workflow-level turn/token budgets
/// must have remaining capacity before a turn executes.
pub fn check_budget_available(
    task: &TaskNode,
    blueprint: &AgentBlueprint,
    workflow: &WorkflowState,
) -> Result<(), StateMachineError> {
    if task.usage.turns_used >= blueprint.budget.max_turns {
        return Err(StateMachineError::BudgetExceeded {
            scope: format!("task:{}", task.id),
            detail: format!(
                "turns_used ({}) >= max_turns ({})",
                task.usage.turns_used, blueprint.budget.max_turns
            ),
        });
    }
    if task.usage.tokens_used >= blueprint.budget.max_tokens {
        return Err(StateMachineError::BudgetExceeded {
            scope: format!("task:{}", task.id),
            detail: format!(
                "tokens_used ({}) >= max_tokens ({})",
                task.usage.tokens_used, blueprint.budget.max_tokens
            ),
        });
    }
    if workflow.global_budget.turns_used >= workflow.global_budget.max_turns {
        return Err(StateMachineError::BudgetExceeded {
            scope: format!("workflow:{}", workflow.id),
            detail: format!(
                "global turns_used ({}) >= max_turns ({})",
                workflow.global_budget.turns_used, workflow.global_budget.max_turns
            ),
        });
    }
    if workflow.global_budget.tokens_used >= workflow.global_budget.max_tokens {
        return Err(StateMachineError::BudgetExceeded {
            scope: format!("workflow:{}", workflow.id),
            detail: format!(
                "global tokens_used ({}) >= max_tokens ({})",
                workflow.global_budget.tokens_used, workflow.global_budget.max_tokens
            ),
        });
    }
    Ok(())
}

pub fn requires_approval(blueprint: &AgentBlueprint, capability: &str) -> bool {
    blueprint
        .requires_approval_for
        .iter()
        .any(|c| c == capability)
}

/// Deterministic approval gate: if the capability requires human approval,
/// transitions the task into `Blocked(AwaitingApproval)` and returns `Ok(true)`.
pub fn request_approval_gate(
    task: &mut TaskNode,
    blueprint: &AgentBlueprint,
    capability: &str,
    summary: &str,
) -> Result<bool, StateMachineError> {
    if !requires_approval(blueprint, capability) {
        return Ok(false);
    }
    transition_task(
        task,
        TaskStatus::Blocked,
        Some(BlockReason::AwaitingApproval {
            action: capability.to_string(),
            summary: summary.to_string(),
            requested_at: Utc::now(),
        }),
    )?;
    Ok(true)
}

/// Resolves an `AwaitingApproval` gate deterministically.
pub fn resolve_approval(
    task: &mut TaskNode,
    approved: bool,
    reason: Option<String>,
) -> Result<(), StateMachineError> {
    match (&task.status, &task.block_reason) {
        (TaskStatus::Blocked, Some(BlockReason::AwaitingApproval { .. })) => {
            if approved {
                transition_task(task, TaskStatus::Running, None)
            } else {
                task.block_reason = Some(BlockReason::Cancelled {
                    reason: reason.unwrap_or_else(|| "Rejected by user".to_string()),
                });
                task.updated_at = Utc::now();
                Ok(())
            }
        }
        _ => Err(StateMachineError::NotAwaitingApproval(task.id.clone())),
    }
}
