use std::sync::Arc;
use tauri::State;
use vesper_orchestrator::OrchestratorEngine;
use vesper_state_machine::{AgentBlueprint, EventMessage, WorkflowState};

pub struct AppState {
    pub engine: Arc<OrchestratorEngine>,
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
