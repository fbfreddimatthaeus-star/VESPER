import { GitBranch, ShieldCheck } from "lucide-react";
import type {
  LocalToolsStatus,
  ProjectGitInfo,
  ProviderSettings,
  WorkflowState,
} from "../types/vesper";

interface StatusBarProps {
  localTools: LocalToolsStatus;
  providerSettings: ProviderSettings;
  workflow: WorkflowState | null;
  gitInfo: ProjectGitInfo;
  onOpenSettings: () => void;
}

export function StatusBar({
  localTools,
  providerSettings,
  workflow,
  gitInfo,
  onOpenSettings,
}: StatusBarProps) {
  const cliMap = new Map(localTools.clis.map((c) => [c.id, c]));
  const activeFd = providerSettings.providers.find(
    (p) => p.id === providerSettings.front_desk_provider_id
  );

  const claudeInstalled = cliMap.get("claude_cli")?.installed ?? false;
  const codexInstalled = cliMap.get("codex_cli")?.installed ?? false;
  const geminiInstalled = cliMap.get("gemini_cli")?.installed ?? false;

  const pct =
    activeFd && activeFd.token_budget > 0
      ? Math.max(
          0,
          Math.round(
            100 - (activeFd.tokens_used / activeFd.token_budget) * 100
          )
        )
      : 100;

  return (
    <footer className="h-7 shrink-0 bg-[#0B0D12] border-t border-[#222736] px-3 flex items-center justify-between text-[11px] text-[#7D8597] select-none">
      {/* Left: Local Models & CLI Quotas (click to configure) */}
      <button
        type="button"
        onClick={onOpenSettings}
        className="flex items-center gap-3.5 hover:text-[#E8EAED] transition-colors truncate"
        title="Provider & CLI-Status in Einstellungen bearbeiten"
      >
        <span className="flex items-center gap-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              localTools.ollama_online ? "bg-[#10B981]" : "bg-[#7D8597]/60"
            }`}
          />
          <span>
            Ollama{" "}
            {localTools.ollama_online
              ? `${localTools.ollama_models.length} Models`
              : "offline"}
          </span>
        </span>

        <span className="flex items-center gap-1">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              claudeInstalled ? "bg-[#38BDF8]" : "bg-[#222736]"
            }`}
          />
          <span>Claude CLI</span>
        </span>

        <span className="flex items-center gap-1">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              codexInstalled ? "bg-[#38BDF8]" : "bg-[#222736]"
            }`}
          />
          <span>Codex CLI</span>
        </span>

        <span className="hidden md:flex items-center gap-1">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              geminiInstalled ? "bg-[#38BDF8]" : "bg-[#222736]"
            }`}
          />
          <span>Gemini CLI</span>
        </span>

        {activeFd && (
          <span className="hidden lg:inline font-mono text-[#E8EAED]/80">
            · Aktiv: {activeFd.name} ({pct}% Budget)
          </span>
        )}
      </button>

      {/* Right: Git branch + VESPER deterministic guardrails */}
      <div className="flex items-center gap-3 shrink-0">
        {gitInfo.is_git_repo && gitInfo.branch && (
          <span className="flex items-center gap-1 font-mono text-[#7D8597]">
            <GitBranch className="w-3 h-3" />
            <span>{gitInfo.branch}</span>
            {gitInfo.changed_files.length > 0 && (
              <span className="text-[#F59E0B]">
                ({gitInfo.changed_files.length})
              </span>
            )}
          </span>
        )}

        <span className="flex items-center gap-1.5 font-mono">
          <ShieldCheck className="w-3 h-3 text-[#38BDF8]" />
          {workflow ? (
            <span>
              Worker {workflow.active_workers.length}/{workflow.spawn_limit} ·
              Turns {workflow.global_budget.turns_used}/
              {workflow.global_budget.max_turns}
            </span>
          ) : (
            <span>Guardrails aktiv</span>
          )}
        </span>
      </div>
    </footer>
  );
}
