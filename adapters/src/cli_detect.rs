use crate::openai_http::OpenAiHttpProvider;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DetectedCli {
    pub id: String,
    pub name: String,
    pub command: String,
    pub installed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalToolsStatus {
    pub clis: Vec<DetectedCli>,
    pub ollama_online: bool,
    pub ollama_models: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectGitInfo {
    pub is_git_repo: bool,
    pub branch: Option<String>,
    pub changed_files: Vec<String>,
}

pub fn find_on_path(binary: &str) -> bool {
    let Some(path_var) = std::env::var_os("PATH") else {
        return false;
    };
    for dir in std::env::split_paths(&path_var) {
        let candidate = dir.join(binary);
        if candidate.is_file() {
            return true;
        }
        #[cfg(target_os = "windows")]
        {
            for ext in ["exe", "cmd", "bat"] {
                let with_ext = dir.join(format!("{binary}.{ext}"));
                if with_ext.is_file() {
                    return true;
                }
            }
        }
    }
    false
}

pub async fn detect_local_tools(ollama_endpoint: &str) -> LocalToolsStatus {
    let cli_defs = [
        ("claude_cli", "Claude Code", "claude"),
        ("codex_cli", "Codex CLI", "codex"),
        ("gemini_cli", "Gemini CLI", "gemini"),
        ("opencode_cli", "OpenCode", "opencode"),
        ("copilot_cli", "Copilot CLI", "copilot"),
        ("ollama", "Ollama", "ollama"),
        ("git", "Git", "git"),
        ("gh", "GitHub CLI", "gh"),
    ];

    let clis = cli_defs
        .into_iter()
        .map(|(id, name, cmd)| DetectedCli {
            id: id.to_string(),
            name: name.to_string(),
            command: cmd.to_string(),
            installed: find_on_path(cmd),
        })
        .collect();

    let ollama = OpenAiHttpProvider::new(ollama_endpoint.to_string(), None);
    let (ollama_online, ollama_models) = match ollama.list_models().await {
        Ok(models) => (true, models),
        Err(_) => (false, Vec::new()),
    };

    LocalToolsStatus {
        clis,
        ollama_online,
        ollama_models,
    }
}

pub fn inspect_git_repo(folder: &Path) -> ProjectGitInfo {
    if !folder.is_dir() {
        return ProjectGitInfo {
            is_git_repo: false,
            branch: None,
            changed_files: Vec::new(),
        };
    }

    let branch_out = Command::new("git")
        .args(["rev-parse", "--abbrev-ref", "HEAD"])
        .current_dir(folder)
        .output();

    let Ok(branch_out) = branch_out else {
        return ProjectGitInfo {
            is_git_repo: false,
            branch: None,
            changed_files: Vec::new(),
        };
    };

    if !branch_out.status.success() {
        return ProjectGitInfo {
            is_git_repo: false,
            branch: None,
            changed_files: Vec::new(),
        };
    }

    let branch = String::from_utf8_lossy(&branch_out.stdout)
        .trim()
        .to_string();

    let status_out = Command::new("git")
        .args(["status", "--porcelain"])
        .current_dir(folder)
        .output();

    let changed_files = match status_out {
        Ok(out) if out.status.success() => String::from_utf8_lossy(&out.stdout)
            .lines()
            .filter_map(|line| {
                let trimmed = line.trim();
                if trimmed.is_empty() {
                    None
                } else {
                    Some(trimmed.to_string())
                }
            })
            .collect(),
        _ => Vec::new(),
    };

    ProjectGitInfo {
        is_git_repo: true,
        branch: Some(branch),
        changed_files,
    }
}

pub fn git_undo_worktree(folder: &Path) -> Result<String, String> {
    if !folder.is_dir() {
        return Err(format!("Ordner existiert nicht: {}", folder.display()));
    }

    let before = inspect_git_repo(folder);
    if !before.is_git_repo {
        return Err("Kein Git-Repository in diesem Projektordner.".to_string());
    }

    let out = Command::new("git")
        .args(["checkout", "--", "."])
        .current_dir(folder)
        .output()
        .map_err(|e| format!("Git-Befehl fehlgeschlagen: {e}"))?;

    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr);
        return Err(format!("Git Undo fehlgeschlagen: {}", stderr.trim()));
    }

    Ok(format!(
        "Arbeitsverzeichnis zurückgesetzt ({} geänderte Einträge wiederhergestellt).",
        before.changed_files.len()
    ))
}
