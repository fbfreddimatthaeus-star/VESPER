use chrono::Utc;
use std::collections::BTreeMap;
use vesper_state_machine::{TaskNode, TaskStatus, TaskUsage};

/// Decomposes a briefing into a structured TaskNode graph assigned to `worker.coder_pty`.
pub fn plan_tasks_from_briefing(
    workflow_id: &str,
    briefing: &str,
) -> BTreeMap<String, TaskNode> {
    let now = Utc::now();
    let mut tasks = BTreeMap::new();

    let task1 = TaskNode {
        id: "task-01".to_string(),
        workflow_id: workflow_id.to_string(),
        title: "Aufgabe analysieren & im Worker ausführen".to_string(),
        description: briefing.to_string(),
        assigned_blueprint_id: "worker.coder_pty".to_string(),
        assigned_worker_id: None,
        dependencies: vec![],
        status: TaskStatus::Queued,
        block_reason: None,
        context_files: vec![],
        usage: TaskUsage::default(),
        result_summary: None,
        created_at: now,
        updated_at: now,
    };

    tasks.insert(task1.id.clone(), task1);
    tasks
}
