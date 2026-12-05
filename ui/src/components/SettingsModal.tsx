import { useState } from "react";
import {
  X,
  Eye,
  EyeOff,
  RefreshCw,
  Plus,
  Check,
  ShieldCheck,
  Terminal,
  Cpu,
  Layers,
} from "lucide-react";
import type {
  AgentBlueprint,
  LocalToolsStatus,
  ProviderProfile,
  ProviderSettings,
  WorkflowState,
} from "../types/vesper";

interface SettingsModalProps {
  open: boolean;
  settings: ProviderSettings;
  localTools: LocalToolsStatus;
  blueprints: AgentBlueprint[];
  workflow: WorkflowState | null;
  onClose: () => void;
  onSave: (next: ProviderSettings) => Promise<void>;
  onRefreshTools: () => Promise<void>;
}

type SettingsTab = "providers" | "clis" | "guardrails" | "blueprints";

export function SettingsModal({
  open,
  settings,
  localTools,
  blueprints,
  workflow,
  onClose,
  onSave,
  onRefreshTools,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>("providers");
  const [draft, setDraft] = useState<ProviderSettings>(settings);
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  if (!open) return null;

  const updateProvider = (id: string, patch: Partial<ProviderProfile>) => {
    setDraft((prev) => ({
      ...prev,
      providers: prev.providers.map((p) =>
        p.id === id ? { ...p, ...patch } : p
      ),
    }));
  };

  const addCustomProvider = () => {
    const id = `custom-${Date.now().toString(36)}`;
    const custom: ProviderProfile = {
      id,
      name: "Custom OpenAI Endpoint",
      kind: "open_ai_http",
      endpoint: "http://localhost:8000/v1",
      api_key: "",
      model_id: "default-model",
      cli_command: "",
      cli_args: [],
      enabled: true,
      token_budget: 250000,
      tokens_used: 0,
    };
    setDraft((prev) => ({
      ...prev,
      providers: [...prev.providers, custom],
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshTools();
    } finally {
      setRefreshing(false);
    }
  };

  const httpProviders = draft.providers.filter((p) => p.kind !== "cli_pty");
  const cliProviders = draft.providers.filter((p) => p.kind === "cli_pty");

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl max-h-[85vh] rounded-xl bg-[#151822] border border-[#222736] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#222736] flex items-center justify-between bg-[#0B0D12]">
          <div>
            <h2 className="text-sm font-semibold text-[#E8EAED]">
              VESPER Einstellungen
            </h2>
            <p className="text-xs text-[#7D8597]">
              Modelle, API-Keys, Coding-CLIs & deterministische Guardrails
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#7D8597] hover:text-[#E8EAED] hover:bg-[#151822]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-2.5 border-b border-[#222736] bg-[#0B0D12]/60 flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setTab("providers")}
            className={`flex items-center gap-1.5 px-3 py-2 border-b-2 transition-colors ${
              tab === "providers"
                ? "border-[#38BDF8] text-[#E8EAED]"
                : "border-transparent text-[#7D8597] hover:text-[#E8EAED]"
            }`}
          >
            <Cpu className="w-3.5 h-3.5" /> Providers & APIs
          </button>
          <button
            type="button"
            onClick={() => setTab("clis")}
            className={`flex items-center gap-1.5 px-3 py-2 border-b-2 transition-colors ${
              tab === "clis"
                ? "border-[#38BDF8] text-[#E8EAED]"
                : "border-transparent text-[#7D8597] hover:text-[#E8EAED]"
            }`}
          >
            <Terminal className="w-3.5 h-3.5" /> Coding CLIs
          </button>
          <button
            type="button"
            onClick={() => setTab("guardrails")}
            className={`flex items-center gap-1.5 px-3 py-2 border-b-2 transition-colors ${
              tab === "guardrails"
                ? "border-[#38BDF8] text-[#E8EAED]"
                : "border-transparent text-[#7D8597] hover:text-[#E8EAED]"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Guardrails
          </button>
          <button
            type="button"
            onClick={() => setTab("blueprints")}
            className={`flex items-center gap-1.5 px-3 py-2 border-b-2 transition-colors ${
              tab === "blueprints"
                ? "border-[#38BDF8] text-[#E8EAED]"
                : "border-transparent text-[#7D8597] hover:text-[#E8EAED]"
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> Blueprints ({blueprints.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === "providers" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg bg-[#10131A] border border-[#222736] p-3">
                <div>
                  <label className="block text-[11px] text-[#7D8597] mb-1">
                    Standard Front-Desk Provider (Ebene 1)
                  </label>
                  <select
                    value={draft.front_desk_provider_id}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        front_desk_provider_id: e.target.value,
                      }))
                    }
                    className="w-full bg-[#151822] border border-[#222736] rounded px-2.5 py-1.5 text-xs text-[#E8EAED] focus:outline-none focus:border-[#38BDF8]/50"
                  >
                    {draft.providers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.model_id})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[#7D8597] mb-1">
                    Standard Agent-Chat Provider
                  </label>
                  <select
                    value={draft.orchestrator_provider_id}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        orchestrator_provider_id: e.target.value,
                      }))
                    }
                    className="w-full bg-[#151822] border border-[#222736] rounded px-2.5 py-1.5 text-xs text-[#E8EAED] focus:outline-none focus:border-[#38BDF8]/50"
                  >
                    {draft.providers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.model_id})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                {httpProviders.map((p) => {
                  const keyVisible = Boolean(showKeys[p.id]);
                  return (
                    <div
                      key={p.id}
                      className="rounded-lg bg-[#10131A] border border-[#222736] p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={p.name}
                          onChange={(e) =>
                            updateProvider(p.id, { name: e.target.value })
                          }
                          className="bg-transparent text-xs font-medium text-[#E8EAED] focus:outline-none focus:bg-[#151822] px-1 rounded"
                        />
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="font-mono text-[#7D8597]">
                            {p.tokens_used.toLocaleString()} /{" "}
                            {p.token_budget.toLocaleString()} tok
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateProvider(p.id, { tokens_used: 0 })
                            }
                            className="text-[#7D8597] hover:text-[#E8EAED] underline"
                          >
                            Reset
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <div>
                          <label className="block text-[10px] text-[#7D8597] mb-0.5">
                            Endpoint URL
                          </label>
                          <input
                            type="text"
                            value={p.endpoint}
                            onChange={(e) =>
                              updateProvider(p.id, { endpoint: e.target.value })
                            }
                            className="w-full bg-[#151822] border border-[#222736] rounded px-2 py-1 text-xs font-mono text-[#E8EAED] focus:outline-none focus:border-[#38BDF8]/50"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] text-[#7D8597] mb-0.5">
                            Modell-ID
                          </label>
                          <input
                            type="text"
                            list={
                              p.id === "ollama"
                                ? "settings-ollama-models"
                                : undefined
                            }
                            value={p.model_id}
                            onChange={(e) =>
                              updateProvider(p.id, { model_id: e.target.value })
                            }
                            className="w-full bg-[#151822] border border-[#222736] rounded px-2 py-1 text-xs font-mono text-[#E8EAED] focus:outline-none focus:border-[#38BDF8]/50"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] text-[#7D8597] mb-0.5">
                            API-Key (optional für lokal)
                          </label>
                          <div className="flex items-center bg-[#151822] border border-[#222736] rounded px-2 py-1">
                            <input
                              type={keyVisible ? "text" : "password"}
                              value={p.api_key}
                              onChange={(e) =>
                                updateProvider(p.id, {
                                  api_key: e.target.value,
                                  enabled: e.target.value.trim().length > 0,
                                })
                              }
                              placeholder="sk-..."
                              className="flex-1 bg-transparent text-xs font-mono text-[#E8EAED] focus:outline-none min-w-0"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setShowKeys((prev) => ({
                                  ...prev,
                                  [p.id]: !prev[p.id],
                                }))
                              }
                              className="text-[#7D8597] hover:text-[#E8EAED] ml-1"
                            >
                              {keyVisible ? (
                                <EyeOff className="w-3 h-3" />
                              ) : (
                                <Eye className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {localTools.ollama_models.length > 0 && (
                  <datalist id="settings-ollama-models">
                    {localTools.ollama_models.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                )}

                <button
                  type="button"
                  onClick={addCustomProvider}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-[#222736] text-xs text-[#7D8597] hover:text-[#E8EAED] hover:border-[#38BDF8]/50"
                >
                  <Plus className="w-3.5 h-3.5" /> Eigenen OpenAI-kompatiblen
                  Endpoint hinzufügen
                </button>
              </div>
            </>
          )}

          {tab === "clis" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-[#7D8597]">
                  Lokale CLI-Tools werden automatisch über{" "}
                  <code className="font-mono text-[#E8EAED]">PATH</code> erkannt
                  und im ConPTY-Wrapper ausgeführt.
                </p>
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1B202E] border border-[#222736] text-xs text-[#E8EAED] hover:border-[#38BDF8]/50"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${refreshing ? "animate-spin" : ""}`}
                  />
                  Neu scannen
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {localTools.clis.map((cli) => (
                  <div
                    key={cli.id}
                    className="rounded-lg bg-[#10131A] border border-[#222736] p-2.5 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-xs font-medium text-[#E8EAED]">
                        {cli.name}
                      </div>
                      <div className="text-[10px] font-mono text-[#7D8597]">
                        {cli.command}
                      </div>
                    </div>
                    <span
                      className={`w-2 h-2 rounded-full ${
                        cli.installed ? "bg-[#10B981]" : "bg-[#222736]"
                      }`}
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-2.5">
                {cliProviders.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-lg bg-[#10131A] border border-[#222736] p-3 grid grid-cols-1 sm:grid-cols-3 gap-2"
                  >
                    <div>
                      <label className="block text-[10px] text-[#7D8597] mb-0.5">
                        Name
                      </label>
                      <input
                        type="text"
                        value={p.name}
                        onChange={(e) =>
                          updateProvider(p.id, { name: e.target.value })
                        }
                        className="w-full bg-[#151822] border border-[#222736] rounded px-2 py-1 text-xs text-[#E8EAED]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#7D8597] mb-0.5">
                        CLI Binary
                      </label>
                      <input
                        type="text"
                        value={p.cli_command}
                        onChange={(e) =>
                          updateProvider(p.id, { cli_command: e.target.value })
                        }
                        className="w-full bg-[#151822] border border-[#222736] rounded px-2 py-1 text-xs font-mono text-[#E8EAED]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#7D8597] mb-0.5">
                        Args (Leerzeichen-getrennt)
                      </label>
                      <input
                        type="text"
                        value={p.cli_args.join(" ")}
                        onChange={(e) =>
                          updateProvider(p.id, {
                            cli_args: e.target.value
                              .split(" ")
                              .filter((s) => s.length > 0),
                          })
                        }
                        className="w-full bg-[#151822] border border-[#222736] rounded px-2 py-1 text-xs font-mono text-[#E8EAED]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "guardrails" && (
            <div className="space-y-3 text-xs">
              <div className="rounded-lg bg-[#10131A] border border-[#222736] p-3.5 space-y-2">
                <div className="font-medium text-[#E8EAED]">
                  Deterministische Rust State-Machine Invarianten
                </div>
                <ul className="space-y-1.5 text-[#7D8597] list-disc pl-4">
                  <li>
                    <strong className="text-[#E8EAED]">Spawn-Monopol:</strong>{" "}
                    Nur Ebene 2 (Orchestrator) darf Worker instanziieren
                    (`UnauthorizedSpawn` auf Code-Ebene).
                  </li>
                  <li>
                    <strong className="text-[#E8EAED]">Spawn-Limit:</strong>{" "}
                    Maximal {workflow?.spawn_limit ?? 3} gleichzeitige Worker.
                  </li>
                  <li>
                    <strong className="text-[#E8EAED]">
                      Approval-Gates:
                    </strong>{" "}
                    Schreibende/irreversible Aktionen (`fs_write`, `shell_exec`,
                    `git_push`) blockieren deterministisch bis zu deinem
                    Approve.
                  </li>
                  <li>
                    <strong className="text-[#E8EAED]">
                      Persistentes Event-Log:
                    </strong>{" "}
                    Alle Workflows, Canvas-Layouts und Events liegen lokal in
                    SQLite (`vesper.db`).
                  </li>
                </ul>
              </div>
            </div>
          )}

          {tab === "blueprints" && (
            <div className="space-y-2.5">
              {blueprints.length === 0 ? (
                <p className="text-xs text-[#7D8597]">
                  Blueprints werden beim Start aus der Desktop-App geladen.
                </p>
              ) : (
                blueprints.map((bp) => (
                  <div
                    key={bp.id}
                    className="rounded-lg bg-[#10131A] border border-[#222736] p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#E8EAED]">
                        {bp.name}
                      </span>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#151822] border border-[#222736] text-[#38BDF8]">
                        {bp.tier} · {bp.adapter_type}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-[#7D8597]">
                      ID: {bp.id} · Max Turns: {bp.budget.max_turns} · Approval:{" "}
                      {bp.requires_approval_for.length > 0
                        ? bp.requires_approval_for.join(", ")
                        : "keine"}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#222736] bg-[#0B0D12] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-md bg-[#151822] border border-[#222736] text-xs text-[#E8EAED] hover:bg-[#1B202E]"
          >
            Abbrechen
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#38BDF8]/20 border border-[#38BDF8]/40 text-xs font-medium text-[#38BDF8] hover:bg-[#38BDF8]/30 disabled:opacity-40"
          >
            <Check className="w-3.5 h-3.5" /> Speichern
          </button>
        </div>
      </div>
    </div>
  );
}
