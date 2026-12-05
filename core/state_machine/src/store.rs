use crate::guards::StateMachineError;
use crate::models::{EventMessage, WorkflowState};
use rusqlite::{params, Connection};
use std::path::Path;
use std::sync::Mutex;

pub struct SqliteStore {
    conn: Mutex<Connection>,
}

impl SqliteStore {
    pub fn open(path: &Path) -> Result<Self, StateMachineError> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        }
        let conn = Connection::open(path)
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        let store = Self {
            conn: Mutex::new(conn),
        };
        store.migrate()?;
        Ok(store)
    }

    pub fn open_in_memory() -> Result<Self, StateMachineError> {
        let conn = Connection::open_in_memory()
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        let store = Self {
            conn: Mutex::new(conn),
        };
        store.migrate()?;
        Ok(store)
    }

    fn migrate(&self) -> Result<(), StateMachineError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            CREATE TABLE IF NOT EXISTS workflows (
                id TEXT PRIMARY KEY,
                state_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS events (
                event_id TEXT PRIMARY KEY,
                workflow_id TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                payload_json TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_events_workflow ON events(workflow_id, timestamp);
            CREATE TABLE IF NOT EXISTS app_documents (
                key TEXT PRIMARY KEY,
                value_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            ",
        )
        .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        Ok(())
    }

    pub fn save_workflow(&self, wf: &WorkflowState) -> Result<(), StateMachineError> {
        let json = serde_json::to_string(wf)
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        let now = chrono::Utc::now().to_rfc3339();
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        conn.execute(
            "INSERT INTO workflows (id, state_json, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at",
            params![wf.id, json, now],
        )
        .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        Ok(())
    }

    pub fn load_workflow(&self, id: &str) -> Result<Option<WorkflowState>, StateMachineError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        let mut stmt = conn
            .prepare("SELECT state_json FROM workflows WHERE id = ?1")
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        let mut rows = stmt
            .query(params![id])
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        if let Some(row) = rows
            .next()
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?
        {
            let json: String = row
                .get(0)
                .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
            let wf: WorkflowState = serde_json::from_str(&json)
                .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
            Ok(Some(wf))
        } else {
            Ok(None)
        }
    }

    pub fn list_workflows(&self) -> Result<Vec<WorkflowState>, StateMachineError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        let mut stmt = conn
            .prepare("SELECT state_json FROM workflows ORDER BY updated_at DESC")
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        let rows = stmt
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        let mut out = Vec::new();
        for row in rows {
            let json = row.map_err(|e| StateMachineError::Persistence(e.to_string()))?;
            let wf: WorkflowState = serde_json::from_str(&json)
                .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
            out.push(wf);
        }
        Ok(out)
    }

    pub fn append_event(&self, event: &EventMessage) -> Result<(), StateMachineError> {
        let json = serde_json::to_string(event)
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        conn.execute(
            "INSERT OR IGNORE INTO events (event_id, workflow_id, timestamp, payload_json) VALUES (?1, ?2, ?3, ?4)",
            params![event.event_id, event.workflow_id, event.timestamp.to_rfc3339(), json],
        )
        .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        Ok(())
    }

    pub fn load_events(&self, workflow_id: &str) -> Result<Vec<EventMessage>, StateMachineError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        let mut stmt = conn
            .prepare("SELECT payload_json FROM events WHERE workflow_id = ?1 ORDER BY timestamp ASC")
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        let rows = stmt
            .query_map(params![workflow_id], |row| row.get::<_, String>(0))
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        let mut out = Vec::new();
        for row in rows {
            let json = row.map_err(|e| StateMachineError::Persistence(e.to_string()))?;
            let evt: EventMessage = serde_json::from_str(&json)
                .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
            out.push(evt);
        }
        Ok(out)
    }

    pub fn save_document(&self, key: &str, value_json: &str) -> Result<(), StateMachineError> {
        let now = chrono::Utc::now().to_rfc3339();
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        conn.execute(
            "INSERT INTO app_documents (key, value_json, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at",
            params![key, value_json, now],
        )
        .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        Ok(())
    }

    pub fn load_document(&self, key: &str) -> Result<Option<String>, StateMachineError> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        let mut stmt = conn
            .prepare("SELECT value_json FROM app_documents WHERE key = ?1")
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        let mut rows = stmt
            .query(params![key])
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
        if let Some(row) = rows
            .next()
            .map_err(|e| StateMachineError::Persistence(e.to_string()))?
        {
            let json: String = row
                .get(0)
                .map_err(|e| StateMachineError::Persistence(e.to_string()))?;
            Ok(Some(json))
        } else {
            Ok(None)
        }
    }
}
