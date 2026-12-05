use crate::traits::{AdapterError, LlmMessage, LlmProvider, LlmResponse};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::time::Duration;

pub struct OpenAiHttpProvider {
    pub endpoint: String,
    pub api_key: Option<String>,
    client: reqwest::Client,
}

impl OpenAiHttpProvider {
    pub fn new(endpoint: String, api_key: Option<String>) -> Self {
        Self {
            endpoint,
            api_key,
            client: reqwest::Client::new(),
        }
    }

    pub async fn list_models(&self) -> Result<Vec<String>, AdapterError> {
        let url = format!("{}/models", self.endpoint.trim_end_matches('/'));
        let mut req = self.client.get(&url).timeout(Duration::from_secs(3));
        if let Some(key) = &self.api_key {
            if !key.trim().is_empty() {
                req = req.bearer_auth(key.trim());
            }
        }
        let resp = req
            .send()
            .await
            .map_err(|e| AdapterError::Http(format!("Models request failed: {e}")))?;
        if !resp.status().is_success() {
            return Err(AdapterError::Http(format!("HTTP {}", resp.status())));
        }
        let parsed: ModelsResponse = resp
            .json()
            .await
            .map_err(|e| AdapterError::Http(format!("Invalid models JSON: {e}")))?;
        Ok(parsed.data.into_iter().map(|m| m.id).collect())
    }
}

#[derive(Deserialize)]
struct ModelsResponse {
    data: Vec<ModelEntry>,
}

#[derive(Deserialize)]
struct ModelEntry {
    id: String,
}

#[derive(Serialize)]
struct ChatRequest<'a> {
    model: &'a str,
    temperature: f32,
    messages: &'a [LlmMessage],
}

#[derive(Deserialize)]
struct ChatChoice {
    message: ChatChoiceMessage,
}

#[derive(Deserialize)]
struct ChatChoiceMessage {
    content: String,
}

#[derive(Deserialize)]
struct ChatUsage {
    total_tokens: Option<u64>,
}

#[derive(Deserialize)]
struct ChatResponse {
    choices: Vec<ChatChoice>,
    usage: Option<ChatUsage>,
}

#[async_trait]
impl LlmProvider for OpenAiHttpProvider {
    async fn complete(
        &self,
        model_id: &str,
        temperature: f32,
        messages: &[LlmMessage],
    ) -> Result<LlmResponse, AdapterError> {
        let url = format!("{}/chat/completions", self.endpoint.trim_end_matches('/'));
        let req_body = ChatRequest {
            model: model_id,
            temperature,
            messages,
        };

        let mut req = self.client.post(&url).json(&req_body);
        if let Some(key) = &self.api_key {
            if !key.trim().is_empty() {
                req = req.bearer_auth(key.trim());
            }
        }
        if self.endpoint.contains("openrouter.ai") {
            req = req
                .header("HTTP-Referer", "https://vesper.local")
                .header("X-Title", "VESPER Desktop");
        }

        let resp = req
            .send()
            .await
            .map_err(|e| AdapterError::Http(format!("Request failed: {e}")))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            return Err(AdapterError::Http(format!("HTTP {status}: {body}")));
        }

        let parsed: ChatResponse = resp
            .json()
            .await
            .map_err(|e| AdapterError::Http(format!("Invalid JSON response: {e}")))?;

        let content = parsed
            .choices
            .into_iter()
            .next()
            .map(|c| c.message.content)
            .unwrap_or_default();

        let tokens_used = parsed.usage.and_then(|u| u.total_tokens).unwrap_or(0);

        Ok(LlmResponse {
            content,
            tokens_used,
        })
    }
}
