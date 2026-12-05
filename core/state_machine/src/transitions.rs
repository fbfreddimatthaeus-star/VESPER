use crate::guards::StateMachineError;
use crate::models::{BlockReason, TaskNode, TaskStatus};
use chrono::Utc;

pub fn can_transition(from: TaskStatus, to: TaskStatus) -> bool {
    matches!(
        (from, to),
        (TaskStatus::Queued, TaskStatus::Running)
            | (TaskStatus::Queued, TaskStatus::Blocked)
            | (TaskStatus::Running, TaskStatus::Review)
            | (TaskStatus::Running, TaskStatus::Blocked)
            | (TaskStatus::Running, TaskStatus::Done)
            | (TaskStatus::Review, TaskStatus::Done)
            | (TaskStatus::Review, TaskStatus::Queued)
            | (TaskStatus::Review, TaskStatus::Blocked)
            | (TaskStatus::Blocked, TaskStatus::Running)
            | (TaskStatus::Blocked, TaskStatus::Queued)
            | (TaskStatus::Blocked, TaskStatus::Done)
    )
}

pub fn transition_task(
    task: &mut TaskNode,
    to: TaskStatus,
    block_reason: Option<BlockReason>,
) -> Result<(), StateMachineError> {
    if !can_transition(task.status, to) {
        return Err(StateMachineError::InvalidTransition {
            from: task.status,
            to,
        });
    }
    task.status = to;
    task.block_reason = if to == TaskStatus::Blocked {
        block_reason
    } else {
        None
    };
    task.updated_at = Utc::now();
    Ok(())
}
