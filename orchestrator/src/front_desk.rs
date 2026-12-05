use std::sync::Arc;
use vesper_adapters::{LlmMessage, LlmProvider};
use vesper_state_machine::AgentBlueprint;

pub struct FrontDeskAgent {
    blueprint: AgentBlueprint,
    llm: Arc<dyn LlmProvider>,
}

pub struct FrontDeskResult {
    pub reply_text: String,
    pub briefing_title: String,
    pub briefing_body: String,
}

impl FrontDeskAgent {
    pub fn new(blueprint: AgentBlueprint, llm: Arc<dyn LlmProvider>) -> Self {
        Self { blueprint, llm }
    }

    /// Need-to-Know: Front-Desk never receives deep code or long logs.
    /// It only sees the user's message and produces a concise reply + structured briefing.
    pub async fn process_message(&self, user_text: &str) -> Result<FrontDeskResult, String> {
        let messages = vec![
            LlmMessage {
                role: "system".to_string(),
                content: self.blueprint.system_prompt_template.clone(),
            },
            LlmMessage {
                role: "user".to_string(),
                content: user_text.to_string(),
            },
        ];

        let resp = self
            .llm
            .complete(
                &self.blueprint.model_config.model_id,
                self.blueprint.model_config.temperature,
                &messages,
            )
            .await
            .map_err(|e| e.to_string())?;

        let title = user_text
            .lines()
            .next()
            .unwrap_or("Neuer Auftrag")
            .chars()
            .take(48)
            .collect::<String>();

        Ok(FrontDeskResult {
            reply_text: resp.content,
            briefing_title: title,
            briefing_body: user_text.to_string(),
        })
    }
}
