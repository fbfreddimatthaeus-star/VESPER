import { useState, type FormEvent } from "react";
import {
  Send,
  Mic,
  MicOff,
  Eye,
  Hammer,
  RotateCcw,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  Loader2,
} from "lucide-react";
import type {
  AgentMode,
  CanvasCard,
  LocalToolsStatus,
  ProjectGitInfo,
  ProviderProfile,
} from "../../types/vesper";
import { useVoiceDictation } from "../../hooks/useVoiceDictation";

interface AgentChatCardBodyProps {
  card: CanvasCard;
  providers: ProviderProfile[];
  localTools: LocalToolsStatus;
  gitInfo: ProjectGitInfo;
  hasFlowTargets: boolean;
  onChangeProvider: (providerId: string) => void;
  onChangeModel: (model: string) => void;
  onChangeMode: (mode: AgentMode) => void;
  onSend: (text: string) => void;
  onGitUndo: () => void;
  onForwardFlow: (text: string) => void;
}

export function AgentChatCardBody({
  card,
  providers,
  localTools,
  gitInfo,
  hasFlowTargets,
  onChangeProvider,
  onChangeModel,
  onChangeMode,
  onSend,
  onGitUndo,
  onForwardFlow,
}: AgentChatCardBodyProps) {
  const [input, setInput] = useState("");
  const [stepsExpanded, setStepsExpanded] = useState(false);

  const voice = useVoiceDictation((transcript) =>
    setInput((prev) => (prev ? `${prev} ${transcript}` : transcript))
  );

  const activeProvider =
    providers.find((p) => p.id === card.providerId) ?? providers[0];
  const currentModel = card.modelOverride || activeProvider?.model_id || "";
  const isBusy = card.status === "running";

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isBusy) return;
    onSend(input);
    setInput("");
  };

  const lastAssistant = [...card.messages]
    .reverse()
    .find((m) => m.role === "assistant")?.content;

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Provider Switcher + Model + Mode + Git Undo */}
      <div className="px-2.5 py-1.5 border-b border-[#222736] bg-[#10131A]/70 flex items-center gap-1.5 flex-wrap">
        <select
          value={card.providerId}
          onChange={(e) => onChangeProvider(e.target.value)}
          title="Provider / CLI im laufenden Chat wechseln"
          className="bg-[#1B202E] border border-[#222736] rounded px-1.5 py-0.5 text-[11px] text-[#E8EAED] focus:outline-none focus:border-[#38BDF8]/50 max-w-[140px]"
        >
          {providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <input
          type="text"
          list={`models-${card.id}`}
          value={currentModel}
          onChange={(e) => onChangeModel(e.target.value)}
          placeholder="Modell-ID"
          className="flex-1 min-w-[90px] bg-[#1B202E] border border-[#222736] rounded px-1.5 py-0.5 text-[11px] font-mono text-[#E8EAED] placeholder:text-[#7D8597] focus:outline-none focus:border-[#38BDF8]/50"
        />
        {card.providerId === "ollama" && localTools.ollama_models.length > 0 && (
          <datalist id={`models-${card.id}`}>
            {localTools.ollama_models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        )}

        <button
          type="button"
          onClick={() =>
            onChangeMode(card.mode === "builder" ? "look_only" : "builder")
          }
          title={
            card.mode === "look_only"
              ? "Look-Only: Nur lesen & analysieren"
              : "Builder: Voller Arbeitsmodus"
          }
          className={`flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] transition-colors ${
            card.mode === "look_only"
              ? "bg-[#38BDF8]/15 border-[#38BDF8]/40 text-[#38BDF8]"
              : "bg-[#1B202E] border-[#222736] text-[#7D8597] hover:text-[#E8EAED]"
          }`}
        >
          {card.mode === "look_only" ? (
            <>
              <Eye className="w-2.5 h-2.5" />
              <span>Look-Only</span>
            </>
          ) : (
            <>
              <Hammer className="w-2.5 h-2.5" />
              <span>Builder</span>
            </>
          )}
        </button>

        {gitInfo.is_git_repo && gitInfo.changed_files.length > 0 && (
          <button
            type="button"
            onClick={onGitUndo}
            title={`Letzte Dateiänderungen via Git zurücksetzen (${gitInfo.changed_files.length})`}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[#F59E0B] hover:bg-[#F59E0B]/20 text-[10px]"
          >
            <RotateCcw className="w-2.5 h-2.5" />
            <span>Undo</span>
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {card.messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${
              m.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[90%] rounded-lg px-3 py-2 text-xs leading-relaxed border ${
                m.role === "user"
                  ? "bg-[#1B202E] border-[#222736] text-[#E8EAED]"
                  : m.role === "system"
                    ? "bg-[#10131A]/80 border-[#222736] text-[#7D8597]"
                    : "bg-[#10131A]/60 border-[#222736]/80 text-[#E8EAED]"
              }`}
            >
              <div className="whitespace-pre-wrap break-words">{m.content}</div>
              {m.role === "assistant" && (m.providerName || m.tokensUsed) && (
                <div className="mt-1.5 pt-1 border-t border-[#222736]/70 flex items-center justify-between gap-2 text-[10px] font-mono text-[#7D8597]">
                  <span>
                    {m.providerName} · {m.modelId}
                  </span>
                  <span>
                    {m.durationMs ? `${(m.durationMs / 1000).toFixed(1)}s` : ""}
                    {m.tokensUsed ? ` · ${m.tokensUsed} tok` : ""}
                  </span>
                </div>
              )}
            </div>
          </div>
        ))}

        {isBusy && (
          <div className="flex items-center gap-2 text-xs text-[#38BDF8] px-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{activeProvider?.name ?? "Agent"} arbeitet...</span>
          </div>
        )}
      </div>

      {/* Collapsible Steps & Tool Output */}
      {card.steps.length > 0 && (
        <div className="border-t border-[#222736]/80 bg-[#10131A]/60">
          <div className="flex items-center justify-between px-3 py-1">
            <button
              type="button"
              onClick={() => setStepsExpanded((s) => !s)}
              className="flex items-center gap-1.5 text-[11px] text-[#7D8597] hover:text-[#E8EAED]"
            >
              {stepsExpanded ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronRight className="w-3 h-3" />
              )}
              <span>Schritte & CLI-Output ({card.steps.length})</span>
            </button>

            {hasFlowTargets && lastAssistant && (
              <button
                type="button"
                onClick={() => onForwardFlow(lastAssistant)}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#38BDF8]/15 text-[#38BDF8] hover:bg-[#38BDF8]/25 text-[10px]"
              >
                <span>An Flow weiterleiten</span>
                <ArrowRight className="w-2.5 h-2.5" />
              </button>
            )}
          </div>

          {stepsExpanded && (
            <div className="max-h-36 overflow-y-auto px-3 pb-2 space-y-1.5">
              {card.steps.map((s) => (
                <div
                  key={s.id}
                  className="rounded border border-[#222736] bg-[#0B0D12] p-2 text-[10px] font-mono"
                >
                  <div className="flex items-center justify-between text-[#7D8597] mb-1">
                    <span>{s.title}</span>
                    <span
                      className={
                        s.status === "error"
                          ? "text-[#F59E0B]"
                          : s.status === "running"
                            ? "text-[#38BDF8]"
                            : "text-[#10B981]"
                      }
                    >
                      {s.status}
                    </span>
                  </div>
                  <pre className="whitespace-pre-wrap text-[#E8EAED]/85">
                    {s.detail}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Flow button even before steps */}
      {card.steps.length === 0 && hasFlowTargets && lastAssistant && (
        <div className="px-3 py-1 border-t border-[#222736]/70 flex justify-end">
          <button
            type="button"
            onClick={() => onForwardFlow(lastAssistant)}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#38BDF8]/15 text-[#38BDF8] hover:bg-[#38BDF8]/25 text-[10px]"
          >
            <span>An Flow weiterleiten</span>
            <ArrowRight className="w-2.5 h-2.5" />
          </button>
        </div>
      )}

      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 border-t border-[#222736] bg-[#151822]"
      >
        <div className="flex items-center gap-1.5 rounded-lg bg-[#10131A] border border-[#222736] px-2.5 py-1.5 focus-within:border-[#38BDF8]/50">
          {voice.supported && (
            <button
              type="button"
              onClick={voice.toggle}
              title="Spracheingabe"
              className={`p-1 rounded transition-colors ${
                voice.listening
                  ? "text-[#38BDF8] bg-[#38BDF8]/15 animate-pulse"
                  : "text-[#7D8597] hover:text-[#E8EAED]"
              }`}
            >
              {voice.listening ? (
                <MicOff className="w-3.5 h-3.5" />
              ) : (
                <Mic className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Nachricht an ${activeProvider?.name ?? "Agent"}...`}
            className="flex-1 bg-transparent text-xs text-[#E8EAED] placeholder:text-[#7D8597] focus:outline-none"
          />
          <button
            type="submit"
            disabled={isBusy || !input.trim()}
            className="p-1.5 rounded bg-[#38BDF8]/15 text-[#38BDF8] hover:bg-[#38BDF8]/25 disabled:opacity-35 transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>
    </div>
  );
}
