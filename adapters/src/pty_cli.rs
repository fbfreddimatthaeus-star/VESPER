use crate::traits::{AdapterError, WorkerAdapter, WorkerExecutionContext, WorkerStepOutcome};
use async_trait::async_trait;
use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use std::io::Read;
use tokio::sync::mpsc;

pub struct PtyCliAdapter;

#[async_trait]
impl WorkerAdapter for PtyCliAdapter {
    fn adapter_id(&self) -> &'static str {
        "pty_cli"
    }

    async fn execute_step(
        &self,
        ctx: WorkerExecutionContext,
        output_tx: mpsc::UnboundedSender<String>,
    ) -> Result<WorkerStepOutcome, AdapterError> {
        // Gate shell_exec before spawning PTY if not yet approved
        if ctx.approved_action.is_none() && ctx.task.usage.turns_used == 0 {
            return Ok(WorkerStepOutcome::RequestApproval {
                capability: "shell_exec".to_string(),
                summary: format!("PTY-Kommando für Task '{}' ausführen", ctx.task.title),
            });
        }

        let msg = format!("[VESPER PTY] Task {}: {}", ctx.task.id, ctx.task.title);
        let working_dir = ctx.working_dir.clone();
        let worker_id = ctx.worker_id.clone();
        let task_title = ctx.task.title.clone();

        let captured = tokio::task::spawn_blocking(move || -> Result<String, AdapterError> {
            let pty_system = native_pty_system();
            let pair = pty_system
                .openpty(PtySize {
                    rows: 24,
                    cols: 100,
                    pixel_width: 0,
                    pixel_height: 0,
                })
                .map_err(|e| AdapterError::Pty(e.to_string()))?;

            #[cfg(target_os = "windows")]
            let mut cmd = {
                let mut c = CommandBuilder::new("cmd.exe");
                c.args(["/C", "echo", &msg]);
                c
            };

            #[cfg(not(target_os = "windows"))]
            let mut cmd = {
                let command_str = format!("echo \"{}\"", msg);
                let mut c = CommandBuilder::new("sh");
                c.args(["-c", &command_str]);
                c
            };

            cmd.cwd(working_dir);

            let mut child = pair
                .slave
                .spawn_command(cmd)
                .map_err(|e| AdapterError::Pty(e.to_string()))?;
            drop(pair.slave);

            let mut reader = pair
                .master
                .try_clone_reader()
                .map_err(|e| AdapterError::Pty(e.to_string()))?;

            let reader_handle = std::thread::spawn(move || {
                let mut buf = [0u8; 1024];
                let mut full_output = String::new();
                loop {
                    match reader.read(&mut buf) {
                        Ok(0) => break,
                        Ok(n) => {
                            let chunk = String::from_utf8_lossy(&buf[..n]).to_string();
                            let _ = output_tx.send(chunk.clone());
                            full_output.push_str(&chunk);
                        }
                        Err(_) => break,
                    }
                }
                full_output
            });

            let status = child.wait().map_err(|e| AdapterError::Pty(e.to_string()))?;
            // Dropping master closes Windows ConPTY (ClosePseudoConsole), flushing remaining
            // output and closing the stdout pipe so the reader thread reaches EOF.
            drop(pair.master);

            let full_output = reader_handle
                .join()
                .map_err(|_| AdapterError::Pty("PTY reader thread panicked".to_string()))?;

            if !status.success() {
                return Err(AdapterError::Pty(format!(
                    "PTY process exited with status {:?}",
                    status
                )));
            }
            let _ = worker_id;
            Ok(full_output)
        })
        .await
        .map_err(|e| AdapterError::Pty(e.to_string()))??;

        Ok(WorkerStepOutcome::Completed {
            summary: format!(
                "PTY-Task '{}' abgeschlossen. Output: {}",
                task_title,
                captured.trim()
            ),
            tokens_used: 250,
        })
    }
}
