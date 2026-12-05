#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;

use commands::AppState;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{Emitter, Manager};
use vesper_adapters::{LlmProvider, OpenAiHttpProvider};
use vesper_orchestrator::OrchestratorEngine;
use vesper_state_machine::{AgentBlueprint, SqliteStore};

fn resolve_workspace_root() -> PathBuf {
    let cwd = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."));
    if cwd.join("blueprints").exists() {
        cwd
    } else if let Some(parent) = cwd.parent() {
        if parent.join("blueprints").exists() {
            return parent.to_path_buf();
        }
        cwd
    } else {
        cwd
    }
}

fn build_llm_provider() -> Arc<dyn LlmProvider> {
    let endpoint = std::env::var("VESPER_LLM_ENDPOINT")
        .unwrap_or_else(|_| "http://localhost:11434/v1".to_string());
    let api_key = std::env::var("VESPER_LLM_API_KEY").ok();
    Arc::new(OpenAiHttpProvider::new(endpoint, api_key))
}

fn main() {
    let root = resolve_workspace_root();
    let blueprints = AgentBlueprint::load_from_dir(&root.join("blueprints"))
        .expect("Failed to load blueprints from blueprints/");
    let store = Arc::new(
        SqliteStore::open(&root.join(".vesper").join("vesper.db"))
            .expect("Failed to open SQLite store"),
    );
    let llm = build_llm_provider();
    let engine = Arc::new(
        OrchestratorEngine::new(store, blueprints, llm, root)
            .expect("Failed to initialize OrchestratorEngine"),
    );

    let event_engine = engine.clone();

    tauri::Builder::default()
        .manage(AppState { engine })
        .setup(move |app| {
            let handle = app.app_handle().clone();
            let mut rx = event_engine.subscribe_events();
            tauri::async_runtime::spawn(async move {
                while let Ok(evt) = rx.recv().await {
                    let _ = handle.emit("vesper://event", &evt);
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::send_user_message,
            commands::approve_task,
            commands::set_workflow_paused,
            commands::list_workflows,
            commands::get_workflow_events,
            commands::list_blueprints,
        ])
        .run(tauri::generate_context!())
        .expect("error while running VESPER");
}
