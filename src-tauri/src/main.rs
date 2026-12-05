#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;

use commands::AppState;
use std::path::{Path, PathBuf};
use std::sync::{Arc, RwLock};
use tauri::{Emitter, Manager};
use vesper_adapters::{DynamicLlmProvider, LlmProvider, ProviderSettings};
use vesper_orchestrator::OrchestratorEngine;
use vesper_state_machine::{AgentBlueprint, SqliteStore};

const DEFAULT_BLUEPRINTS: &[(&str, &str)] = &[
    (
        "front_desk.default.json",
        include_str!("../../blueprints/front_desk.default.json"),
    ),
    (
        "orchestrator.default.json",
        include_str!("../../blueprints/orchestrator.default.json"),
    ),
    (
        "worker.coder_pty.json",
        include_str!("../../blueprints/worker.coder_pty.json"),
    ),
];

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

fn dir_has_json(dir: &Path) -> bool {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return false;
    };
    entries.flatten().any(|entry| {
        let path = entry.path();
        path.is_file() && path.extension().and_then(|s| s.to_str()) == Some("json")
    })
}

fn seed_blueprints_if_empty(
    target_dir: &Path,
    resource_blueprints_dir: Option<PathBuf>,
) -> Result<(), Box<dyn std::error::Error>> {
    std::fs::create_dir_all(target_dir)?;
    if dir_has_json(target_dir) {
        return Ok(());
    }

    let mut copied = 0usize;
    if let Some(res_dir) = resource_blueprints_dir {
        if res_dir.is_dir() {
            for entry in std::fs::read_dir(&res_dir)? {
                let entry = entry?;
                let path = entry.path();
                if path.is_file() && path.extension().and_then(|s| s.to_str()) == Some("json") {
                    if let Some(name) = path.file_name() {
                        std::fs::copy(&path, target_dir.join(name))?;
                        copied += 1;
                    }
                }
            }
        }
    }

    if copied == 0 {
        for (filename, content) in DEFAULT_BLUEPRINTS {
            std::fs::write(target_dir.join(filename), content)?;
        }
    }

    Ok(())
}

fn load_or_init_provider_settings(store: &SqliteStore) -> ProviderSettings {
    if let Ok(Some(json)) = store.load_document("provider_settings") {
        if let Ok(parsed) = serde_json::from_str::<ProviderSettings>(&json) {
            return parsed;
        }
    }

    let mut settings = ProviderSettings::default_presets();
    if let Ok(endpoint) = std::env::var("VESPER_LLM_ENDPOINT") {
        if !endpoint.trim().is_empty() {
            if let Some(ollama) = settings.providers.iter_mut().find(|p| p.id == "ollama") {
                ollama.endpoint = endpoint;
            }
        }
    }
    if let Ok(api_key) = std::env::var("VESPER_LLM_API_KEY") {
        if !api_key.trim().is_empty() {
            if let Some(openai) = settings.providers.iter_mut().find(|p| p.id == "openai") {
                openai.api_key = api_key;
                openai.enabled = true;
            }
        }
    }
    settings
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let root = resolve_workspace_root();
            let is_dev_checkout =
                root.join("Cargo.toml").is_file() && root.join("blueprints").is_dir();

            let (blueprints_dir, db_path, working_dir) = if is_dev_checkout {
                (
                    root.join("blueprints"),
                    root.join(".vesper").join("vesper.db"),
                    root,
                )
            } else {
                let app_data_dir = app.path().app_data_dir()?;
                std::fs::create_dir_all(&app_data_dir)?;
                let blueprints_dir = app_data_dir.join("blueprints");
                let resource_bp = app.path().resource_dir().ok().map(|r| r.join("blueprints"));
                seed_blueprints_if_empty(&blueprints_dir, resource_bp)?;
                let db_path = app_data_dir.join("vesper.db");
                let working_dir = app
                    .path()
                    .home_dir()
                    .unwrap_or_else(|_| app_data_dir.clone());
                (blueprints_dir, db_path, working_dir)
            };

            let blueprints = AgentBlueprint::load_from_dir(&blueprints_dir)
                .map_err(|e| -> Box<dyn std::error::Error> { e.into() })?;
            let store = Arc::new(SqliteStore::open(&db_path)?);
            let initial_settings = load_or_init_provider_settings(&store);
            let provider_settings = Arc::new(RwLock::new(initial_settings));
            let llm: Arc<dyn LlmProvider> =
                Arc::new(DynamicLlmProvider::new(provider_settings.clone()));

            let engine = Arc::new(
                OrchestratorEngine::new(store.clone(), blueprints, llm, working_dir.clone())
                    .map_err(|e| -> Box<dyn std::error::Error> { e.into() })?,
            );

            app.manage(AppState {
                engine: engine.clone(),
                store,
                provider_settings,
                default_home_dir: working_dir,
            });

            let handle = app.app_handle().clone();
            let mut rx = engine.subscribe_events();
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
            commands::load_workspace_state,
            commands::save_workspace_state,
            commands::load_provider_settings,
            commands::save_provider_settings,
            commands::detect_local_tools,
            commands::get_default_home_dir,
            commands::list_subdirectories,
            commands::get_project_git_info,
            commands::git_undo_changes,
            commands::send_agent_card_message,
            commands::run_terminal_command,
        ])
        .run(tauri::generate_context!())
        .expect("error while running VESPER");
}
