use crate::traits::{AdapterError, LlmMessage, LlmProvider, LlmResponse};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};

pub struct AnthropicHttpProvider {
    pub endpoint: String,
    pub api_key: String,
    client: reqwest::Client,
}

impl AnthropicHttpProvider {
    pub fn new(endpoint: String, api_key: String) -> Self {
        Self {
            endpoint,
            api_key,
            client: reqwest::Client::new(),
        }
    }
}

#[derive(Serialize)]
struct AnthropicMessage<'a> {
    role: &'a str,
    content: &'a str,
}

#[derive(Serialize)]
struct AnthropicRequest<'a> {
    model: &'a str,
    max_tokens: u32,
    temperature: f32,
    #[serde(skip_serializing_if = "Option::is_none")]
    system: Option<&'a str>,
    messages: Vec<AnthropicMessage<'a>>,
}

#[derive(Deserialize)]
struct AnthropicContentBlock {
    #[serde(rename = "type")]
    kind: String,
    text: Option<String>,
}

#[derive(Deserialize)]
struct AnthropicUsage {
    input_tokens: Option<u64>,
    output_tokens: Option<u64>,
}

#[derive(Deserialize)]
struct AnthropicResponse {
    content: Vec<AnthropicContentBlock>,
    usage: Option<AnthropicUsage>,
}

#[async_trait]
impl LlmProvider for AnthropicHttpProvider {
    async fn complete(
        &self,
        model_id: &str,
        temperature: f32,
        messages: &[LlmMessage],
    ) -> Result<LlmResponse, AdapterError> {
        if self.api_key.trim().is_empty() {
            return Err(AdapterError::Config(
                "Anthropic API-Key fehlt. Bitte in Settings → Providers & APIs eintragen."
                    .to_string(),
            ));
        }

        let base = self.endpoint.trim_end_matches('/');
        let url = if base.ends_with("/v1") {
            format!("{base}/messages")
        } else {
            format!("{base}/v1/messages")
        };

        let mut system_prompt: Option<&str> = None;
        let mut chat_messages = Vec::new();
        for msg in messages {
            if msg.role == "system" {
                system_prompt = Some(msg.content.as_str());
            } else {
                let role = if msg.role == "assistant" {
                    "assistant"
                } else {
                    "user"
                };
                chat_messages.push(AnthropicMessage {
                    role,
                    content: msg.content.as_str(),
                });
            }
        }

        if chat_messages.is_empty() {
            chat_messages.push(AnthropicMessage {
                role: "user",
                content: "Hallo",
            });
        }

        let req_body = AnthropicRequest {
            model: model_id,
            max_tokens: 4096,
            temperature,
            system: system_prompt,
            messages: chat_messages,
        };

        let resp = self
            .client
            .post(&url)
            .header("x-api-key", self.api_key.trim())
            .header("anthropic-version", "2023-06-01")
            .json(&req_body)
            .send()
            .await
            .map_err(|e| AdapterError::Http(format!("Anthropic request failed: {e}")))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            return Err(AdapterError::Http(format!("HTTP {status}: {body}")));
        }

        let parsed: AnthropicResponse = resp
            .json()
            .await
            .map_err(|e| AdapterError::Http(format!("Invalid Anthropic JSON: {e}")))?;

        let content = parsed
            .content
            .into_iter()
            .filter(|b| b.kind == "text")
            .filter_map(|b| b.text)
            .collect::<Vec<_>>()
            .join("\n");

        let tokens_used = parsed
            .usage
            .map(|u| u.input_tokens.unwrap_or(0) + u.output_tokens.unwrap_or(0))
            .unwrap_or(0);

        Ok(LlmResponse {
            content,
            tokens_used,
        })
    }
}
