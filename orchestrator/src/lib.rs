pub mod front_desk;
pub mod planner;
pub mod runner;

pub use front_desk::FrontDeskAgent;
pub use runner::OrchestratorEngine;

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::sync::Arc;
    use vesper_adapters::{AdapterError, LlmMessage, LlmProvider, LlmResponse};
    use vesper_state_machine::{AgentBlueprint, SqliteStore, TaskStatus, WorkflowStatus};

    struct TestLlmStub;

    #[async_trait::async_trait]
    impl LlmProvider for TestLlmStub {
        async fn complete(
            &self,
            _model_id: &str,
            _temperature: f32,
            messages: &[LlmMessage],
        ) -> Result<LlmResponse, AdapterError> {
            let last = messages
                .iter()
                .rev()
                .find(|m| m.role == "user")
                .map(|m| m.content.as_str())
                .unwrap_or("");
            Ok(LlmResponse {
                content: format!("Briefing: {last}"),
                tokens_used: 42,
            })
        }
    }

    #[tokio::test]
    async fn end_to_end_front_desk_orchestrator_pty_worker_approval_flow() {
        let blueprints_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .unwrap()
            .join("blueprints");
        let blueprints = AgentBlueprint::load_from_dir(&blueprints_dir).unwrap();
        let store = Arc::new(SqliteStore::open_in_memory().unwrap());
        let llm = Arc::new(TestLlmStub);

        let engine = OrchestratorEngine::new(
            store.clone(),
            blueprints,
            llm,
            PathBuf::from("."),
        )
        .unwrap();

        // 1. User sends message -> Orchestrator spawns PTY Worker -> hits ApprovalGate
        let wf = engine
            .handle_user_message(None, "Erstelle eine Test-Notiz".to_string())
            .await
            .unwrap();
        assert_eq!(wf.status, WorkflowStatus::Blocked);
        assert_eq!(wf.tasks["task-01"].status, TaskStatus::Blocked);

        // 2. User sends asynchronous PriorityOverrideSignal while blocked
        let wf = engine
            .handle_user_message(Some(wf.id.clone()), "Nutze Markdown-Format".to_string())
            .await
            .unwrap();
        assert_eq!(wf.priority_signals.len(), 1);

        // 3. User approves the gated task -> PTY Worker executes -> Workflow Done
        let wf = engine
            .approve_task(&wf.id, "task-01", true, None)
            .await
            .unwrap();
        assert_eq!(wf.status, WorkflowStatus::Completed);
        assert_eq!(wf.tasks["task-01"].status, TaskStatus::Done);
        assert!(wf.active_workers.is_empty());

        let events = store.load_events(&wf.id).unwrap();
        assert!(events.len() >= 6);
    }
}
