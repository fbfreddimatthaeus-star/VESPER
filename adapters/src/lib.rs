pub mod anthropic_http;
pub mod cli_detect;
pub mod openai_http;
pub mod providers;
pub mod pty_cli;
pub mod traits;

pub use anthropic_http::AnthropicHttpProvider;
pub use cli_detect::{
    detect_local_tools, find_on_path, git_undo_worktree, inspect_git_repo, DetectedCli,
    LocalToolsStatus, ProjectGitInfo,
};
pub use openai_http::OpenAiHttpProvider;
pub use providers::{
    execute_provider_chat, DynamicLlmProvider, ProviderKind, ProviderProfile, ProviderSettings,
};
pub use pty_cli::{run_pty_command, strip_ansi, PtyCliAdapter};
pub use traits::*;

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use std::path::PathBuf;
    use tokio::sync::mpsc;
    use vesper_state_machine::{
        AdapterType, AgentBlueprint, AgentTier, BudgetConfig, ModelConfig, TaskNode, TaskStatus,
        TaskUsage,
    };

    fn test_ctx(approved_action: Option<String>, turns_used: u32) -> WorkerExecutionContext {
        let bp = AgentBlueprint {
            id: "worker.coder_pty".to_string(),
            name: "PTY Worker".to_string(),
            tier: AgentTier::Worker,
            adapter_type: AdapterType::PtyCli,
            model_config: ModelConfig {
                provider: "pty".to_string(),
                model_id: "sh".to_string(),
                endpoint: None,
                temperature: 0.0,
            },
            capabilities: vec!["shell_exec".to_string()],
            requires_approval_for: vec!["shell_exec".to_string()],
            budget: BudgetConfig {
                max_turns: 5,
                max_tokens: 5000,
                timeout_seconds: 30,
            },
            system_prompt_template: String::new(),
        };
        let task = TaskNode {
            id: "t-1".to_string(),
            workflow_id: "wf-1".to_string(),
            title: "Echo Smoke".to_string(),
            description: "Run echo".to_string(),
            assigned_blueprint_id: bp.id.clone(),
            assigned_worker_id: Some("w-1".to_string()),
            dependencies: vec![],
            status: TaskStatus::Running,
            block_reason: None,
            context_files: vec![],
            usage: TaskUsage {
                turns_used,
                tokens_used: 0,
            },
            result_summary: None,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        };
        WorkerExecutionContext {
            worker_id: "w-1".to_string(),
            task,
            blueprint: bp,
            working_dir: PathBuf::from("."),
            priority_instructions: vec![],
            approved_action,
        }
    }

    #[tokio::test]
    async fn pty_adapter_gates_then_executes_command() {
        let adapter = PtyCliAdapter;
        let (tx, mut rx) = mpsc::unbounded_channel();

        // Step 1: gated
        let res1 = adapter
            .execute_step(test_ctx(None, 0), tx.clone())
            .await
            .unwrap();
        assert!(matches!(res1, WorkerStepOutcome::RequestApproval { .. }));

        // Step 2: approved -> executes PTY
        let res2 = adapter
            .execute_step(test_ctx(Some("shell_exec".to_string()), 1), tx)
            .await
            .unwrap();
        match res2 {
            WorkerStepOutcome::Completed { summary, .. } => {
                assert!(summary.contains("VESPER PTY"));
            }
            other => panic!("Expected Completed, got {:?}", other),
        }
        assert!(rx.try_recv().is_ok());
    }

    #[test]
    fn strip_ansi_removes_escape_sequences() {
        let raw = "\x1b[36mVESPER\x1b[0m \x1b]0;title\x07OK\r\n";
        assert_eq!(strip_ansi(raw), "VESPER OK\n");
    }

    #[test]
    fn default_provider_presets_include_http_and_cli() {
        let settings = ProviderSettings::default_presets();
        assert!(settings.get_provider("ollama").is_some());
        assert!(settings.get_provider("anthropic").is_some());
        assert!(settings.get_provider("claude_cli").is_some());
        assert!(settings.get_provider("codex_cli").is_some());
        assert!(settings.get_provider("gemini_cli").is_some());
    }

    #[test]
    fn inspect_git_repo_handles_non_git_folder() {
        let info = inspect_git_repo(std::path::Path::new("/nonexistent-vesper-dir-check"));
        assert!(!info.is_git_repo);
        assert!(info.branch.is_none());
    }
}
