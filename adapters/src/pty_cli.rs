use crate::traits::{AdapterError, WorkerAdapter, WorkerExecutionContext, WorkerStepOutcome};
use async_trait::async_trait;
use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use std::io::Read;
use std::path::PathBuf;
use tokio::sync::mpsc;

pub struct PtyCliAdapter;

/// Strips ANSI CSI/OSC escape sequences and carriage returns for readable output.
pub fn strip_ansi(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut chars = input.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '\x1b' {
            match chars.peek().copied() {
                Some('[') => {
                    chars.next();
                    for nc in chars.by_ref() {
                        if ('@'..='~').contains(&nc) {
                            break;
                        }
                    }
                }
                Some(']') => {
                    chars.next();
                    while let Some(nc) = chars.next() {
                        if nc == '\x07' {
                            break;
                        }
                        if nc == '\x1b' && chars.peek() == Some(&'\\') {
                            chars.next();
                            break;
                        }
                    }
                }
                Some(_) => {
                    chars.next();
                }
                None => break,
            }
        } else if c != '\r' {
            out.push(c);
        }
    }
    out
}

/// Runs any command inside a cross-platform PTY (ConPTY on Windows, PTY on Unix),
/// streaming chunks to `output_tx` while safely draining output to EOF.
pub async fn run_pty_command(
    program: String,
    args: Vec<String>,
    working_dir: PathBuf,
    output_tx: Option<mpsc::UnboundedSender<String>>,
) -> Result<(String, bool), AdapterError> {
    tokio::task::spawn_blocking(move || -> Result<(String, bool), AdapterError> {
        let pty_system = native_pty_system();
        let pair = pty_system
            .openpty(PtySize {
                rows: 32,
                cols: 120,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| AdapterError::Pty(e.to_string()))?;

        let mut cmd = CommandBuilder::new(&program);
        for arg in &args {
            cmd.arg(arg);
        }
        if working_dir.is_dir() {
            cmd.cwd(working_dir);
        }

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
                        if let Some(tx) = &output_tx {
                            let _ = tx.send(chunk.clone());
                        }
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

        Ok((full_output, status.success()))
    })
    .await
    .map_err(|e| AdapterError::Pty(e.to_string()))?
}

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
        let task_title = ctx.task.title.clone();

        #[cfg(target_os = "windows")]
        let (program, args) = (
            "cmd.exe".to_string(),
            vec!["/C".to_string(), "echo".to_string(), msg],
        );

        #[cfg(not(target_os = "windows"))]
        let (program, args) = (
            "sh".to_string(),
            vec!["-c".to_string(), format!("echo \"{}\"", msg)],
        );

        let (captured, success) =
            run_pty_command(program, args, ctx.working_dir.clone(), Some(output_tx)).await?;

        if !success {
            return Err(AdapterError::Pty("PTY process exited with failure".to_string()));
        }

        Ok(WorkerStepOutcome::Completed {
            summary: format!(
                "PTY-Task '{}' abgeschlossen. Output: {}",
                task_title,
                strip_ansi(&captured).trim()
            ),
            tokens_used: 250,
        })
    }
}
