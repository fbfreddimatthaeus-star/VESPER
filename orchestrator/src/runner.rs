use crate::front_desk::FrontDeskAgent;
use crate::planner::plan_tasks_from_briefing;
use chrono::Utc;
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::{broadcast, mpsc};
use uuid::Uuid;
use vesper_adapters::{
    LlmProvider, PtyCliAdapter, WorkerAdapter, WorkerExecutionContext, WorkerStepOutcome,
};
use vesper_state_machine::{
    check_budget_available, check_spawn_allowed, request_approval_gate, resolve_approval,
    transition_task, AgentBlueprint, AgentTier, BlockReason, EventMessage,
    EventPayload, GlobalBudget, PrioritySignal, SqliteStore, TaskStatus, WorkflowState,
    WorkflowStatus,
};

pub struct OrchestratorEngine {
    pub store: Arc<SqliteStore>,
    pub blueprints: BTreeMap<String, AgentBlueprint>,
    pub front_desk: FrontDeskAgent,
    pub pty_worker: PtyCliAdapter,
    pub working_dir: PathBuf,
    pub event_tx: broadcast::Sender<EventMessage>,
}

impl OrchestratorEngine {
    pub fn new(
        store: Arc<SqliteStore>,
        blueprints: BTreeMap<String, AgentBlueprint>,
        llm: Arc<dyn LlmProvider>,
        working_dir: PathBuf,
    ) -> Result<Self, String> {
        let fd_bp = blueprints
            .get("front_desk.default")
            .cloned()
            .ok_or_else(|| "Missing blueprint: front_desk.default".to_string())?;
        let (event_tx, _) = broadcast::channel(256);

        Ok(Self {
            store,
            blueprints,
            front_desk: FrontDeskAgent::new(fd_bp, llm),
            pty_worker: PtyCliAdapter,
            working_dir,
            event_tx,
        })
    }

    pub fn subscribe_events(&self) -> broadcast::Receiver<EventMessage> {
        self.event_tx.subscribe()
    }

    fn emit_event(
        &self,
        workflow_id: &str,
        from_tier: AgentTier,
        from_agent_id: &str,
        to_tier: AgentTier,
        payload: EventPayload,
    ) {
        let evt = EventMessage {
            event_id: format!("evt-{}", Uuid::new_v4()),
            workflow_id: workflow_id.to_string(),
            timestamp: Utc::now(),
            from_tier,
            from_agent_id: from_agent_id.to_string(),
            to_tier,
            payload,
        };
        let _ = self.store.append_event(&evt);
        let _ = self.event_tx.send(evt);
    }

    /// Entry point from UI / Front-Desk:
    /// Starts a new workflow if none is active, or injects a PriorityOverrideSignal into an active workflow.
    pub async fn handle_user_message(
        &self,
        active_workflow_id: Option<String>,
        text: String,
    ) -> Result<WorkflowState, String> {
        if let Some(wf_id) = active_workflow_id {
            if let Some(mut wf) = self.store.load_workflow(&wf_id).map_err(|e| e.to_string())? {
                if wf.status != WorkflowStatus::Completed {
                    let sig_id = format!("sig-{}", Uuid::new_v4());
                    wf.priority_signals.push(PrioritySignal {
                        id: sig_id.clone(),
                        source: AgentTier::FrontDesk,
                        instruction: text.clone(),
                        applied: false,
                        created_at: Utc::now(),
                    });
                    self.store.save_workflow(&wf).map_err(|e| e.to_string())?;
                    self.emit_event(
                        &wf.id,
                        AgentTier::FrontDesk,
                        "front_desk.default",
                        AgentTier::Orchestrator,
                        EventPayload::UserMessage { text: text.clone() },
                    );
                    self.emit_event(
                        &wf.id,
                        AgentTier::FrontDesk,
                        "front_desk.default",
                        AgentTier::Orchestrator,
                        EventPayload::PriorityOverrideSignal {
                            signal_id: sig_id,
                            instruction: text,
                        },
                    );
                    return Ok(wf);
                }
            }
        }

        let wf_id = format!("wf-{}", &Uuid::new_v4().to_string()[..8]);
        self.emit_event(
            &wf_id,
            AgentTier::FrontDesk,
            "user",
            AgentTier::FrontDesk,
            EventPayload::UserMessage { text: text.clone() },
        );

        let fd_res = self.front_desk.process_message(&text).await?;
        self.emit_event(
            &wf_id,
            AgentTier::FrontDesk,
            "front_desk.default",
            AgentTier::FrontDesk,
            EventPayload::FrontDeskReply {
                text: fd_res.reply_text,
            },
        );
        self.emit_event(
            &wf_id,
            AgentTier::FrontDesk,
            "front_desk.default",
            AgentTier::Orchestrator,
            EventPayload::BriefingReady {
                title: fd_res.briefing_title.clone(),
                briefing: fd_res.briefing_body.clone(),
            },
        );

        let tasks = plan_tasks_from_briefing(&wf_id, &fd_res.briefing_body);
        let wf = WorkflowState {
            id: wf_id.clone(),
            title: fd_res.briefing_title,
            briefing: fd_res.briefing_body,
            status: WorkflowStatus::Running,
            active_workers: vec![],
            spawn_limit: 3,
            global_budget: GlobalBudget::default(),
            tasks,
            priority_signals: vec![],
            created_at: Utc::now(),
        };

        for t in wf.tasks.values() {
            self.emit_event(
                &wf.id,
                AgentTier::Orchestrator,
                "orchestrator.default",
                AgentTier::Orchestrator,
                EventPayload::TaskCreated {
                    task_id: t.id.clone(),
                    title: t.title.clone(),
                    blueprint_id: t.assigned_blueprint_id.clone(),
                },
            );
        }

        self.store.save_workflow(&wf).map_err(|e| e.to_string())?;
        self.step_workflow(&wf.id, None).await
    }

    pub async fn step_workflow(
        &self,
        workflow_id: &str,
        approved_action: Option<(String, String)>,
    ) -> Result<WorkflowState, String> {
        let mut wf = self
            .store
            .load_workflow(workflow_id)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| format!("Workflow {workflow_id} not found"))?;

        if wf.status == WorkflowStatus::Paused {
            return Ok(wf);
        }

        // Find first ready task (either newly approved Running task or Queued with all deps Done)
        let target_task_id = if let Some((ref tid, _)) = approved_action {
            Some(tid.clone())
        } else {
            wf.tasks
                .values()
                .find(|t| {
                    t.status == TaskStatus::Queued
                        && t.dependencies.iter().all(|dep| {
                            wf.tasks
                                .get(dep)
                                .map(|d| d.status == TaskStatus::Done)
                                .unwrap_or(false)
                        })
                })
                .map(|t| t.id.clone())
        };

        let Some(task_id) = target_task_id else {
            if wf.tasks.values().all(|t| t.status == TaskStatus::Done) {
                wf.status = WorkflowStatus::Completed;
                self.store.save_workflow(&wf).map_err(|e| e.to_string())?;
            }
            return Ok(wf);
        };

        let bp_id = wf.tasks[&task_id].assigned_blueprint_id.clone();
        let bp = self
            .blueprints
            .get(&bp_id)
            .cloned()
            .ok_or_else(|| format!("Blueprint {bp_id} not found"))?;

        // Deterministic guard: only Orchestrator can spawn & check spawn_limit
        if wf.tasks[&task_id].assigned_worker_id.is_none() {
            check_spawn_allowed(AgentTier::Orchestrator, &wf).map_err(|e| e.to_string())?;
        }

        // Deterministic guard: check turn/token budgets
        if let Err(err) = check_budget_available(&wf.tasks[&task_id], &bp, &wf) {
            let mut task = wf.tasks.get_mut(&task_id).unwrap();
            let from = task.status;
            let reason = BlockReason::BudgetExceeded {
                reason: err.to_string(),
            };
            transition_task(&mut task, TaskStatus::Blocked, Some(reason.clone()))
                .map_err(|e| e.to_string())?;
            wf.status = WorkflowStatus::Blocked;
            self.store.save_workflow(&wf).map_err(|e| e.to_string())?;
            self.emit_event(
                &wf.id,
                AgentTier::Orchestrator,
                "orchestrator.default",
                AgentTier::FrontDesk,
                EventPayload::TaskStateChanged {
                    task_id,
                    from,
                    to: TaskStatus::Blocked,
                    block_reason: Some(reason),
                },
            );
            return Ok(wf);
        }

        // Transition Queued -> Running and assign worker if needed
        let worker_id = {
            let task = wf.tasks.get_mut(&task_id).unwrap();
            let worker_id = if let Some(existing) = &task.assigned_worker_id {
                existing.clone()
            } else {
                let wid = format!("wrk-{}", &Uuid::new_v4().to_string()[..6]);
                task.assigned_worker_id = Some(wid.clone());
                wid
            };

            if task.status == TaskStatus::Queued {
                transition_task(task, TaskStatus::Running, None).map_err(|e| e.to_string())?;
                self.emit_event(
                    &wf.id,
                    AgentTier::Orchestrator,
                    "orchestrator.default",
                    AgentTier::Worker,
                    EventPayload::WorkerSpawned {
                        worker_id: worker_id.clone(),
                        task_id: task_id.clone(),
                        blueprint_id: bp.id.clone(),
                    },
                );
                self.emit_event(
                    &wf.id,
                    AgentTier::Orchestrator,
                    "orchestrator.default",
                    AgentTier::FrontDesk,
                    EventPayload::TaskStateChanged {
                        task_id: task_id.clone(),
                        from: TaskStatus::Queued,
                        to: TaskStatus::Running,
                        block_reason: None,
                    },
                );
            }
            worker_id
        };

        if !wf.active_workers.contains(&worker_id) {
            wf.active_workers.push(worker_id.clone());
        }
        self.store.save_workflow(&wf).map_err(|e| e.to_string())?;

        // Collect unapplied priority signals
        let priority_instructions: Vec<String> = wf
            .priority_signals
            .iter()
            .map(|s| s.instruction.clone())
            .collect();
        for s in &mut wf.priority_signals {
            s.applied = true;
        }

        let ctx = WorkerExecutionContext {
            worker_id: worker_id.clone(),
            task: wf.tasks[&task_id].clone(),
            blueprint: bp.clone(),
            working_dir: self.working_dir.clone(),
            priority_instructions,
            approved_action: approved_action.map(|(_, a)| a),
        };

        let (out_tx, mut out_rx) = mpsc::unbounded_channel();
        let outcome = self
            .pty_worker
            .execute_step(ctx, out_tx)
            .await
            .map_err(|e| e.to_string())?;

        while let Ok(chunk) = out_rx.try_recv() {
            self.emit_event(
                &wf.id,
                AgentTier::Worker,
                &worker_id,
                AgentTier::Orchestrator,
                EventPayload::WorkerOutputChunk {
                    worker_id: worker_id.clone(),
                    task_id: task_id.clone(),
                    chunk,
                },
            );
        }

        // Update turn count
        {
            let task = wf.tasks.get_mut(&task_id).unwrap();
            task.usage.turns_used += 1;
            wf.global_budget.turns_used += 1;
        }

        match outcome {
            WorkerStepOutcome::RequestApproval {
                capability,
                summary,
            } => {
                let gated = {
                    let task = wf.tasks.get_mut(&task_id).unwrap();
                    request_approval_gate(task, &bp, &capability, &summary)
                        .map_err(|e| e.to_string())?
                };
                if gated {
                    wf.status = WorkflowStatus::Blocked;
                    let reason = wf.tasks[&task_id].block_reason.clone();
                    self.store.save_workflow(&wf).map_err(|e| e.to_string())?;
                    self.emit_event(
                        &wf.id,
                        AgentTier::Worker,
                        &worker_id,
                        AgentTier::Orchestrator,
                        EventPayload::ApprovalRequested {
                            task_id: task_id.clone(),
                            capability,
                            detail: summary,
                        },
                    );
                    self.emit_event(
                        &wf.id,
                        AgentTier::Orchestrator,
                        "orchestrator.default",
                        AgentTier::FrontDesk,
                        EventPayload::TaskStateChanged {
                            task_id,
                            from: TaskStatus::Running,
                            to: TaskStatus::Blocked,
                            block_reason: reason,
                        },
                    );
                }
            }
            WorkerStepOutcome::Completed {
                summary,
                tokens_used,
            } => {
                {
                    let task = wf.tasks.get_mut(&task_id).unwrap();
                    task.usage.tokens_used += tokens_used;
                    task.result_summary = Some(summary.clone());
                    transition_task(task, TaskStatus::Review, None).map_err(|e| e.to_string())?;
                    transition_task(task, TaskStatus::Done, None).map_err(|e| e.to_string())?;
                }
                wf.global_budget.tokens_used += tokens_used;
                wf.active_workers.retain(|w| w != &worker_id);
                if wf.tasks.values().all(|t| t.status == TaskStatus::Done) {
                    wf.status = WorkflowStatus::Completed;
                } else {
                    wf.status = WorkflowStatus::Running;
                }
                self.store.save_workflow(&wf).map_err(|e| e.to_string())?;

                self.emit_event(
                    &wf.id,
                    AgentTier::Orchestrator,
                    "orchestrator.default",
                    AgentTier::FrontDesk,
                    EventPayload::TaskStateChanged {
                        task_id: task_id.clone(),
                        from: TaskStatus::Running,
                        to: TaskStatus::Done,
                        block_reason: None,
                    },
                );
                self.emit_event(
                    &wf.id,
                    AgentTier::Orchestrator,
                    "orchestrator.default",
                    AgentTier::FrontDesk,
                    EventPayload::TaskCompleted { task_id, summary },
                );
            }
            WorkerStepOutcome::Failed { error } => {
                let reason = BlockReason::Failed { error };
                let task = wf.tasks.get_mut(&task_id).unwrap();
                transition_task(task, TaskStatus::Blocked, Some(reason.clone()))
                    .map_err(|e| e.to_string())?;
                wf.status = WorkflowStatus::Blocked;
                wf.active_workers.retain(|w| w != &worker_id);
                self.store.save_workflow(&wf).map_err(|e| e.to_string())?;
                self.emit_event(
                    &wf.id,
                    AgentTier::Orchestrator,
                    "orchestrator.default",
                    AgentTier::FrontDesk,
                    EventPayload::TaskStateChanged {
                        task_id,
                        from: TaskStatus::Running,
                        to: TaskStatus::Blocked,
                        block_reason: Some(reason),
                    },
                );
            }
        }

        Ok(wf)
    }

    pub async fn approve_task(
        &self,
        workflow_id: &str,
        task_id: &str,
        approved: bool,
        reason: Option<String>,
    ) -> Result<WorkflowState, String> {
        let mut wf = self
            .store
            .load_workflow(workflow_id)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| format!("Workflow {workflow_id} not found"))?;

        let approved_action = {
            let task = wf
                .tasks
                .get_mut(task_id)
                .ok_or_else(|| format!("Task {task_id} not found"))?;
            let action_name = match &task.block_reason {
                Some(BlockReason::AwaitingApproval { action, .. }) => action.clone(),
                _ => "approved".to_string(),
            };
            resolve_approval(task, approved, reason.clone()).map_err(|e| e.to_string())?;
            action_name
        };

        self.emit_event(
            &wf.id,
            AgentTier::FrontDesk,
            "user",
            AgentTier::Orchestrator,
            EventPayload::UserApprovalDecision {
                task_id: task_id.to_string(),
                approved,
                reason,
            },
        );

        if approved {
            wf.status = WorkflowStatus::Running;
            self.store.save_workflow(&wf).map_err(|e| e.to_string())?;
            self.step_workflow(workflow_id, Some((task_id.to_string(), approved_action)))
                .await
        } else {
            wf.status = WorkflowStatus::Blocked;
            self.store.save_workflow(&wf).map_err(|e| e.to_string())?;
            Ok(wf)
        }
    }

    pub fn set_workflow_paused(&self, workflow_id: &str, paused: bool) -> Result<WorkflowState, String> {
        let mut wf = self
            .store
            .load_workflow(workflow_id)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| format!("Workflow {workflow_id} not found"))?;
        wf.status = if paused {
            WorkflowStatus::Paused
        } else {
            WorkflowStatus::Running
        };
        self.store.save_workflow(&wf).map_err(|e| e.to_string())?;
        Ok(wf)
    }
}
