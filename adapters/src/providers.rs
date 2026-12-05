use crate::anthropic_http::AnthropicHttpProvider;
use crate::openai_http::OpenAiHttpProvider;
use crate::pty_cli::{run_pty_command, strip_ansi};
use crate::traits::{AdapterError, LlmMessage, LlmProvider, LlmResponse};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::{Arc, RwLock};
use tokio::sync::mpsc;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProviderKind {
    OpenAiHttp,
    Anthropic,
    CliPty,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderProfile {
    pub id: String,
    pub name: String,
    pub kind: ProviderKind,
    pub endpoint: String,
    pub api_key: String,
    pub model_id: String,
    pub cli_command: String,
    pub cli_args: Vec<String>,
    pub enabled: bool,
    pub token_budget: u64,
    pub tokens_used: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderSettings {
    pub providers: Vec<ProviderProfile>,
    pub front_desk_provider_id: String,
    pub orchestrator_provider_id: String,
}

impl ProviderSettings {
    pub fn default_presets() -> Self {
        Self {
            providers: vec![
                ProviderProfile {
                    id: "ollama".to_string(),
                    name: "Ollama (Lokal)".to_string(),
                    kind: ProviderKind::OpenAiHttp,
                    endpoint: "http://localhost:11434/v1".to_string(),
                    api_key: String::new(),
                    model_id: "llama3.2".to_string(),
                    cli_command: String::new(),
                    cli_args: vec![],
                    enabled: true,
                    token_budget: 500_000,
                    tokens_used: 0,
                },
                ProviderProfile {
                    id: "lm_studio".to_string(),
                    name: "LM Studio".to_string(),
                    kind: ProviderKind::OpenAiHttp,
                    endpoint: "http://localhost:1234/v1".to_string(),
                    api_key: String::new(),
                    model_id: "local-model".to_string(),
                    cli_command: String::new(),
                    cli_args: vec![],
                    enabled: false,
                    token_budget: 500_000,
                    tokens_used: 0,
                },
                ProviderProfile {
                    id: "openai".to_string(),
                    name: "OpenAI".to_string(),
                    kind: ProviderKind::OpenAiHttp,
                    endpoint: "https://api.openai.com/v1".to_string(),
                    api_key: String::new(),
                    model_id: "gpt-4o-mini".to_string(),
                    cli_command: String::new(),
                    cli_args: vec![],
                    enabled: false,
                    token_budget: 250_000,
                    tokens_used: 0,
                },
                ProviderProfile {
                    id: "anthropic".to_string(),
                    name: "Anthropic (Claude API)".to_string(),
                    kind: ProviderKind::Anthropic,
                    endpoint: "https://api.anthropic.com".to_string(),
                    api_key: String::new(),
                    model_id: "claude-sonnet-4-20250514".to_string(),
                    cli_command: String::new(),
                    cli_args: vec![],
                    enabled: false,
                    token_budget: 250_000,
                    tokens_used: 0,
                },
                ProviderProfile {
                    id: "openrouter".to_string(),
                    name: "OpenRouter".to_string(),
                    kind: ProviderKind::OpenAiHttp,
                    endpoint: "https://openrouter.ai/api/v1".to_string(),
                    api_key: String::new(),
                    model_id: "anthropic/claude-sonnet-4".to_string(),
                    cli_command: String::new(),
                    cli_args: vec![],
                    enabled: false,
                    token_budget: 250_000,
                    tokens_used: 0,
                },
                ProviderProfile {
                    id: "claude_cli".to_string(),
                    name: "Claude Code CLI".to_string(),
                    kind: ProviderKind::CliPty,
                    endpoint: String::new(),
                    api_key: String::new(),
                    model_id: "claude-code".to_string(),
                    cli_command: "claude".to_string(),
                    cli_args: vec!["-p".to_string(), "{{prompt}}".to_string()],
                    enabled: true,
                    token_budget: 200_000,
                    tokens_used: 0,
                },
                ProviderProfile {
                    id: "codex_cli".to_string(),
                    name: "Codex CLI".to_string(),
                    kind: ProviderKind::CliPty,
                    endpoint: String::new(),
                    api_key: String::new(),
                    model_id: "codex-cli".to_string(),
                    cli_command: "codex".to_string(),
                    cli_args: vec!["exec".to_string(), "{{prompt}}".to_string()],
                    enabled: true,
                    token_budget: 200_000,
                    tokens_used: 0,
                },
                ProviderProfile {
                    id: "gemini_cli".to_string(),
                    name: "Gemini CLI".to_string(),
                    kind: ProviderKind::CliPty,
                    endpoint: String::new(),
                    api_key: String::new(),
                    model_id: "gemini-cli".to_string(),
                    cli_command: "gemini".to_string(),
                    cli_args: vec!["-p".to_string(), "{{prompt}}".to_string()],
                    enabled: true,
                    token_budget: 200_000,
                    tokens_used: 0,
                },
            ],
            front_desk_provider_id: "ollama".to_string(),
            orchestrator_provider_id: "ollama".to_string(),
        }
    }

    pub fn get_provider(&self, id: &str) -> Option<&ProviderProfile> {
        self.providers.iter().find(|p| p.id == id)
    }

    pub fn ollama_endpoint(&self) -> String {
        self.get_provider("ollama")
            .map(|p| p.endpoint.clone())
            .filter(|e| !e.trim().is_empty())
            .unwrap_or_else(|| "http://localhost:11434/v1".to_string())
    }
}

fn format_cli_prompt(messages: &[LlmMessage]) -> String {
    if messages.len() <= 2 {
        return messages
            .iter()
            .rev()
            .find(|m| m.role == "user")
            .map(|m| m.content.clone())
            .unwrap_or_default();
    }
    messages
        .iter()
        .map(|m| format!("[{}]: {}", m.role.to_uppercase(), m.content))
        .collect::<Vec<_>>()
        .join("\n\n")
}

pub async fn execute_provider_chat(
    profile: &ProviderProfile,
    model_override: Option<&str>,
    messages: &[LlmMessage],
    working_dir: &Path,
    output_tx: Option<mpsc::UnboundedSender<String>>,
) -> Result<LlmResponse, AdapterError> {
    let model = model_override
        .filter(|m| !m.trim().is_empty())
        .unwrap_or(profile.model_id.as_str());

    match profile.kind {
        ProviderKind::OpenAiHttp => {
            let api_key = if profile.api_key.trim().is_empty() {
                None
            } else {
                Some(profile.api_key.clone())
            };
            let client = OpenAiHttpProvider::new(profile.endpoint.clone(), api_key);
            client.complete(model, 0.3, messages).await
        }
        ProviderKind::Anthropic => {
            let client =
                AnthropicHttpProvider::new(profile.endpoint.clone(), profile.api_key.clone());
            client.complete(model, 0.3, messages).await
        }
        ProviderKind::CliPty => {
            let prompt = format_cli_prompt(messages);
            let args = profile
                .cli_args
                .iter()
                .map(|a| a.replace("{{prompt}}", &prompt))
                .collect::<Vec<_>>();

            let (raw_output, success) = run_pty_command(
                profile.cli_command.clone(),
                args,
                working_dir.to_path_buf(),
                output_tx,
            )
            .await?;

            let clean = strip_ansi(&raw_output).trim().to_string();
            if !success && clean.is_empty() {
                return Err(AdapterError::Pty(format!(
                    "CLI '{}' beendete mit Fehlercode.",
                    profile.cli_command
                )));
            }

            let approx_tokens = ((prompt.len() + clean.len()) / 4).max(1) as u64;
            Ok(LlmResponse {
                content: if clean.is_empty() {
                    "(Keine Ausgabe)".to_string()
                } else {
                    clean
                },
                tokens_used: approx_tokens,
            })
        }
    }
}

/// Dynamic LlmProvider bound to live ProviderSettings (updates apply immediately without restart).
pub struct DynamicLlmProvider {
    settings: Arc<RwLock<ProviderSettings>>,
}

impl DynamicLlmProvider {
    pub fn new(settings: Arc<RwLock<ProviderSettings>>) -> Self {
        Self { settings }
    }
}

#[async_trait]
impl LlmProvider for DynamicLlmProvider {
    async fn complete(
        &self,
        model_id: &str,
        _temperature: f32,
        messages: &[LlmMessage],
    ) -> Result<LlmResponse, AdapterError> {
        let profile = {
            let guard = self
                .settings
                .read()
                .map_err(|_| AdapterError::Config("Settings lock poisoned".to_string()))?;
            guard
                .get_provider(&guard.front_desk_provider_id)
                .cloned()
                .or_else(|| guard.providers.first().cloned())
                .ok_or_else(|| AdapterError::Config("Kein Provider konfiguriert".to_string()))?
        };

        let model_override = if profile.model_id.trim().is_empty() {
            Some(model_id)
        } else {
            None
        };
        let cwd = std::env::current_dir().unwrap_or_else(|_| std::path::PathBuf::from("."));
        execute_provider_chat(&profile, model_override, messages, &cwd, None).await
    }
}
