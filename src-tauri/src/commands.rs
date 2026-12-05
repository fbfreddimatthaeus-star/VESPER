use serde::Serialize;
use std::path::PathBuf;
use std::sync::{Arc, RwLock};
use std::time::Instant;
use tauri::{Emitter, State};
use tokio::sync::mpsc;
use vesper_adapters::{
    detect_local_tools as probe_local_tools, execute_provider_chat, git_undo_worktree,
    inspect_git_repo, run_pty_command, strip_ansi, LlmMessage, LocalToolsStatus, ProjectGitInfo,
    ProviderSettings,
};
use vesper_orchestrator::OrchestratorEngine;
use vesper_state_machine::{AgentBlueprint, EventMessage, SqliteStore, WorkflowState};

pub struct AppState {
    pub engine: Arc<OrchestratorEngine>,
    pub store: Arc<SqliteStore>,
    pub provider_settings: Arc<RwLock<ProviderSettings>>,
    pub default_home_dir: PathBuf,
}

#[derive(Clone, Serialize)]
pub struct CardOutputChunk {
    pub card_id: String,
    pub chunk: String,
}

#[derive(Serialize)]
pub struct AgentCardReply {
    pub content: String,
    pub tokens_used: u64,
    pub duration_ms: u64,
    pub provider_name: String,
    pub model_id: String,
}

#[derive(Serialize)]
pub struct TerminalCommandResult {
    pub requires_approval: bool,
    pub output: String,
    pub success: bool,
    pub summary: String,
}

#[tauri::command]
pub async fn send_user_message(
    state: State<'_, AppState>,
    active_workflow_id: Option<String>,
    text: String,
) -> Result<WorkflowState, String> {
    state
        .engine
        .handle_user_message(active_workflow_id, text)
        .await
}

#[tauri::command]
pub async fn approve_task(
    state: State<'_, AppState>,
    workflow_id: String,
    task_id: String,
    approved: bool,
    reason: Option<String>,
) -> Result<WorkflowState, String> {
    state
        .engine
        .approve_task(&workflow_id, &task_id, approved, reason)
        .await
}

#[tauri::command]
pub fn set_workflow_paused(
    state: State<'_, AppState>,
    workflow_id: String,
    paused: bool,
) -> Result<WorkflowState, String> {
    state.engine.set_workflow_paused(&workflow_id, paused)
}

#[tauri::command]
pub fn list_workflows(state: State<'_, AppState>) -> Result<Vec<WorkflowState>, String> {
    state.engine.store.list_workflows().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_workflow_events(
    state: State<'_, AppState>,
    workflow_id: String,
) -> Result<Vec<EventMessage>, String> {
    state
        .engine
        .store
        .load_events(&workflow_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_blueprints(state: State<'_, AppState>) -> Vec<AgentBlueprint> {
    state.engine.blueprints.values().cloned().collect()
}

#[tauri::command]
pub fn load_workspace_state(state: State<'_, AppState>) -> Result<Option<String>, String> {
    state
        .store
        .load_document("workspace_state")
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_workspace_state(
    state: State<'_, AppState>,
    state_json: String,
) -> Result<(), String> {
    state
        .store
        .save_document("workspace_state", &state_json)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn load_provider_settings(state: State<'_, AppState>) -> Result<ProviderSettings, String> {
    let guard = state
        .provider_settings
        .read()
        .map_err(|_| "Settings lock poisoned".to_string())?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn save_provider_settings(
    state: State<'_, AppState>,
    settings: ProviderSettings,
) -> Result<(), String> {
    let json = serde_json::to_string(&settings).map_err(|e| e.to_string())?;
    state
        .store
        .save_document("provider_settings", &json)
        .map_err(|e| e.to_string())?;
    let mut guard = state
        .provider_settings
        .write()
        .map_err(|_| "Settings lock poisoned".to_string())?;
    *guard = settings;
    Ok(())
}

#[tauri::command]
pub async fn detect_local_tools(state: State<'_, AppState>) -> Result<LocalToolsStatus, String> {
    let endpoint = {
        let guard = state
            .provider_settings
            .read()
            .map_err(|_| "Settings lock poisoned".to_string())?;
        guard.ollama_endpoint()
    };
    Ok(probe_local_tools(&endpoint).await)
}

#[tauri::command]
pub fn get_default_home_dir(state: State<'_, AppState>) -> String {
    state.default_home_dir.to_string_lossy().to_string()
}

#[tauri::command]
pub fn list_subdirectories(path: String) -> Result<Vec<String>, String> {
    let target = PathBuf::from(&path);
    if !target.is_dir() {
        return Err(format!("Ordner existiert nicht: {path}"));
    }
    let mut dirs = Vec::new();
    let entries = std::fs::read_dir(&target).map_err(|e| e.to_string())?;
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                if !name.starts_with('.') {
                    dirs.push(p.to_string_lossy().to_string());
                }
            }
        }
    }
    dirs.sort();
    Ok(dirs)
}

#[tauri::command]
pub fn get_project_git_info(folder_path: String) -> ProjectGitInfo {
    inspect_git_repo(&PathBuf::from(folder_path))
}

#[tauri::command]
pub fn git_undo_changes(folder_path: String) -> Result<String, String> {
    git_undo_worktree(&PathBuf::from(folder_path))
}

#[tauri::command]
pub async fn send_agent_card_message(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    card_id: String,
    provider_id: String,
    model_override: Option<String>,
    mode: String,
    folder_path: String,
    messages: Vec<LlmMessage>,
) -> Result<AgentCardReply, String> {
    let profile = {
        let guard = state
            .provider_settings
            .read()
            .map_err(|_| "Settings lock poisoned".to_string())?;
        guard
            .get_provider(&provider_id)
            .cloned()
            .or_else(|| guard.providers.first().cloned())
            .ok_or_else(|| format!("Provider '{provider_id}' nicht gefunden"))?
    };

    let mut prompt_messages = Vec::with_capacity(messages.len() + 1);
    if mode == "look_only" {
        prompt_messages.push(LlmMessage {
            role: "system".to_string(),
            content: "LOOK-ONLY MODUS: Analysiere, lies und berichte nur. Nimm KEINE Schreibänderungen oder destruktiven Aktionen vor.".to_string(),
        });
    }
    prompt_messages.extend(messages);

    let (tx, mut rx) = mpsc::unbounded_channel::<String>();
    let emit_handle = app.clone();
    let emit_card_id = card_id.clone();
    let forwarder = tokio::spawn(async move {
        while let Some(chunk) = rx.recv().await {
            let _ = emit_handle.emit(
                "vesper://card-output",
                CardOutputChunk {
                    card_id: emit_card_id.clone(),
                    chunk: strip_ansi(&chunk),
                },
            );
        }
    });

    let working_dir = PathBuf::from(&folder_path);
    let started = Instant::now();
    let resp = execute_provider_chat(
        &profile,
        model_override.as_deref(),
        &prompt_messages,
        &working_dir,
        Some(tx),
    )
    .await
    .map_err(|e| e.to_string())?;
    let duration_ms = started.elapsed().as_millis() as u64;
    let _ = forwarder.await;

    // Update token counter & persist provider settings
    if resp.tokens_used > 0 {
        if let Ok(mut guard) = state.provider_settings.write() {
            if let Some(p) = guard.providers.iter_mut().find(|p| p.id == profile.id) {
                p.tokens_used = p.tokens_used.saturating_add(resp.tokens_used);
            }
            if let Ok(json) = serde_json::to_string(&*guard) {
                let _ = state.store.save_document("provider_settings", &json);
            }
        }
    }

    let used_model = model_override
        .filter(|m| !m.trim().is_empty())
        .unwrap_or_else(|| profile.model_id.clone());

    Ok(AgentCardReply {
        content: resp.content,
        tokens_used: resp.tokens_used,
        duration_ms,
        provider_name: profile.name,
        model_id: used_model,
    })
}

#[tauri::command]
pub async fn run_terminal_command(
    app: tauri::AppHandle,
    card_id: String,
    folder_path: String,
    command: String,
    approved: bool,
) -> Result<TerminalCommandResult, String> {
    if !approved {
        return Ok(TerminalCommandResult {
            requires_approval: true,
            output: String::new(),
            success: false,
            summary: format!("Shell-Ausführung in '{}': {}", folder_path, command),
        });
    }

    #[cfg(target_os = "windows")]
    let (program, args) = (
        "cmd.exe".to_string(),
        vec!["/C".to_string(), command.clone()],
    );

    #[cfg(not(target_os = "windows"))]
    let (program, args) = (
        "sh".to_string(),
        vec!["-c".to_string(), command.clone()],
    );

    let (tx, mut rx) = mpsc::unbounded_channel::<String>();
    let emit_handle = app.clone();
    let emit_card_id = card_id.clone();
    let forwarder = tokio::spawn(async move {
        while let Some(chunk) = rx.recv().await {
            let _ = emit_handle.emit(
                "vesper://card-output",
                CardOutputChunk {
                    card_id: emit_card_id.clone(),
                    chunk: strip_ansi(&chunk),
                },
            );
        }
    });

    let (raw, success) = run_pty_command(program, args, PathBuf::from(&folder_path), Some(tx))
        .await
        .map_err(|e| e.to_string())?;
    let _ = forwarder.await;

    Ok(TerminalCommandResult {
        requires_approval: false,
        output: strip_ansi(&raw),
        success,
        summary: format!("Ausgeführt: {command}"),
    })
}
