pub mod guards;
pub mod models;
pub mod store;
pub mod transitions;

pub use guards::{
    check_budget_available, check_spawn_allowed, request_approval_gate, requires_approval,
    resolve_approval, StateMachineError,
};
pub use models::*;
pub use store::SqliteStore;
pub use transitions::{can_transition, transition_task};

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use std::collections::BTreeMap;

    fn sample_blueprint() -> AgentBlueprint {
        AgentBlueprint {
            id: "worker.mock".to_string(),
            name: "Mock Worker".to_string(),
            tier: AgentTier::Worker,
            adapter_type: AdapterType::Mock,
            model_config: ModelConfig {
                provider: "mock".to_string(),
                model_id: "mock-v1".to_string(),
                endpoint: None,
                temperature: 0.0,
            },
            capabilities: vec!["fs_read".to_string(), "fs_write".to_string()],
            requires_approval_for: vec!["fs_write".to_string()],
            budget: BudgetConfig {
                max_turns: 3,
                max_tokens: 1000,
                timeout_seconds: 30,
            },
            system_prompt_template: "Task {{task_id}}".to_string(),
        }
    }

    fn sample_task(wf_id: &str) -> TaskNode {
        TaskNode {
            id: "task-01".to_string(),
            workflow_id: wf_id.to_string(),
            title: "Test task".to_string(),
            description: "Do something".to_string(),
            assigned_blueprint_id: "worker.mock".to_string(),
            assigned_worker_id: None,
            dependencies: vec![],
            status: TaskStatus::Queued,
            block_reason: None,
            context_files: vec![],
            usage: TaskUsage::default(),
            result_summary: None,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        }
    }

    fn sample_workflow() -> WorkflowState {
        let mut tasks = BTreeMap::new();
        tasks.insert("task-01".to_string(), sample_task("wf-1"));
        WorkflowState {
            id: "wf-1".to_string(),
            title: "Sample WF".to_string(),
            briefing: "Brief".to_string(),
            status: WorkflowStatus::Running,
            active_workers: vec![],
            spawn_limit: 2,
            global_budget: GlobalBudget::default(),
            tasks,
            priority_signals: vec![],
            created_at: Utc::now(),
        }
    }

    #[test]
    fn only_orchestrator_can_spawn_and_respects_limit() {
        let mut wf = sample_workflow();
        assert!(matches!(
            check_spawn_allowed(AgentTier::FrontDesk, &wf),
            Err(StateMachineError::UnauthorizedSpawn(AgentTier::FrontDesk))
        ));
        assert!(matches!(
            check_spawn_allowed(AgentTier::Worker, &wf),
            Err(StateMachineError::UnauthorizedSpawn(AgentTier::Worker))
        ));
        assert!(check_spawn_allowed(AgentTier::Orchestrator, &wf).is_ok());

        wf.active_workers.push("w-1".to_string());
        wf.active_workers.push("w-2".to_string());
        assert!(matches!(
            check_spawn_allowed(AgentTier::Orchestrator, &wf),
            Err(StateMachineError::SpawnLimitExceeded { active: 2, limit: 2 })
        ));
    }

    #[test]
    fn valid_and_invalid_transitions() {
        let mut task = sample_task("wf-1");
        assert!(transition_task(&mut task, TaskStatus::Done, None).is_err());
        assert!(transition_task(&mut task, TaskStatus::Running, None).is_ok());
        assert!(transition_task(&mut task, TaskStatus::Review, None).is_ok());
        assert!(transition_task(&mut task, TaskStatus::Done, None).is_ok());
    }

    #[test]
    fn approval_gate_blocks_and_resumes_on_approve() {
        let bp = sample_blueprint();
        let mut task = sample_task("wf-1");
        transition_task(&mut task, TaskStatus::Running, None).unwrap();

        let gated = request_approval_gate(&mut task, &bp, "fs_write", "Write foo.txt").unwrap();
        assert!(gated);
        assert_eq!(task.status, TaskStatus::Blocked);

        resolve_approval(&mut task, true, None).unwrap();
        assert_eq!(task.status, TaskStatus::Running);
        assert!(task.block_reason.is_none());
    }

    #[test]
    fn budget_guard_blocks_when_exhausted() {
        let bp = sample_blueprint();
        let wf = sample_workflow();
        let mut task = sample_task("wf-1");
        task.usage.turns_used = 3;
        assert!(matches!(
            check_budget_available(&task, &bp, &wf),
            Err(StateMachineError::BudgetExceeded { .. })
        ));
    }

    #[test]
    fn sqlite_roundtrip_workflow_and_events() {
        let store = SqliteStore::open_in_memory().unwrap();
        let wf = sample_workflow();
        store.save_workflow(&wf).unwrap();
        let loaded = store.load_workflow("wf-1").unwrap().unwrap();
        assert_eq!(loaded.id, "wf-1");
        assert_eq!(loaded.tasks.len(), 1);

        let evt = EventMessage {
            event_id: "evt-1".to_string(),
            workflow_id: "wf-1".to_string(),
            timestamp: Utc::now(),
            from_tier: AgentTier::FrontDesk,
            from_agent_id: "fd-1".to_string(),
            to_tier: AgentTier::Orchestrator,
            payload: EventPayload::BriefingReady {
                title: "Test".to_string(),
                briefing: "Build it".to_string(),
            },
        };
        store.append_event(&evt).unwrap();
        let events = store.load_events("wf-1").unwrap();
        assert_eq!(events.len(), 1);
    }

    #[test]
    fn sqlite_document_roundtrip() {
        let store = SqliteStore::open_in_memory().unwrap();
        assert!(store.load_document("workspace_state").unwrap().is_none());

        store
            .save_document("workspace_state", r#"{"active":"v1"}"#)
            .unwrap();
        assert_eq!(
            store.load_document("workspace_state").unwrap().as_deref(),
            Some(r#"{"active":"v1"}"#)
        );

        store
            .save_document("workspace_state", r#"{"active":"v2"}"#)
            .unwrap();
        assert_eq!(
            store.load_document("workspace_state").unwrap().as_deref(),
            Some(r#"{"active":"v2"}"#)
        );
    }
}
