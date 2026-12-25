import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { fetchProviderModels, testLLMConnection } from "../api/client";
import type {
  HealthStatus,
  LLMProviderId,
  LLMTestResult,
  SessionLLMConfig,
} from "../types";

interface Props {
  open: boolean;
  onClose: () => void;
  session: SessionLLMConfig;
  onChange: (next: SessionLLMConfig) => void;
  health: HealthStatus | null;
  setupPrompt?: string | null;
}

interface ProviderOptionMeta {
  id: LLMProviderId;
  shortLabel: string;
  label: string;
  keyLabel: string;
  keyPlaceholder: string;
  keyHelpUrl?: string;
  keyHelpText?: string;
  defaultModel: string;
  presets: string[];
  requiresApiKey: boolean;
  supportsPdf: boolean;
  defaultBaseUrl?: string;
}

const SETTINGS_MODAL_CSS = `
  @keyframes sm-spin { to { transform: rotate(360deg); } }
  @keyframes sm-pop { from { opacity: 0; transform: translateY(10px) scale(.98); } }
  .sm-spin { animation: sm-spin 1s linear infinite; }

  .sm-shell {
    --sm-violet: #7c3aed;
    --sm-pink: #ec2a8b;
    --sm-grad: linear-gradient(115deg, #6d28d9, #c0267e 60%, #d9560b);
    width: 94vw;
    max-width: 600px !important;
    max-height: 92vh;
    display: flex;
    flex-direction: column;
    padding: 0 !important;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: 22px;
    background: var(--surface);
    box-shadow: 0 30px 70px rgba(23, 16, 58, .35);
    animation: sm-pop .2s ease-out;
  }

  /* Header */
  .sm-hero {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 20px 22px;
    background: var(--sm-grad);
    color: #fff;
  }
  .sm-hero h3 { margin: 0 0 2px; color: #fff; font-size: 1.2rem; letter-spacing: -.01em; }
  .sm-hero h3 + div { color: rgba(255,255,255,.88) !important; }
  .sm-hero svg {
    box-sizing: content-box;
    padding: 10px;
    border-radius: 14px;
    stroke: #fff;
    background: rgba(255,255,255,.18);
  }
  .sm-hero .btn.primary {
    background: #fff;
    border-color: #fff;
    color: #3b1478;
    border-radius: 999px;
    padding: 7px 18px;
    font-weight: 700;
  }

  /* Body */
  .sm-body {
    padding: 20px 22px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    overflow-y: auto;
  }
  .sm-body > * { flex-shrink: 0; }

  .sm-privacy-note {
    padding: 11px 14px;
    border-radius: 12px;
    background: rgba(124, 58, 237, .08);
    color: var(--text);
    font-size: .79rem;
    line-height: 1.5;
  }

  /* Provider picker: equal-width segmented control */
  .sm-tabs {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
    gap: 4px;
    padding: 5px;
    border-radius: 14px;
    background: var(--surface-alt);
  }
  .sm-tab {
    display: inline-flex;
    justify-content: center;
    align-items: center;
    gap: 7px;
    padding: 9px 6px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: var(--text);
    font-size: .8rem;
    font-weight: 600;
    cursor: pointer;
    transition: background-color .15s ease;
  }
  .sm-tab:hover { background: var(--surface); }
  .sm-tab.active {
    background: var(--sm-grad);
    color: #fff;
    box-shadow: 0 5px 14px rgba(192, 38, 126, .35);
  }

  .sm-presets { display: flex; flex-wrap: wrap; gap: 6px; }
  .sm-preset-chip {
    padding: 5px 12px;
    border-radius: 999px;
    border: 1px solid var(--border-strong);
    background: transparent;
    color: var(--text);
    font-size: .75rem;
    font-weight: 600;
    cursor: pointer;
  }
  .sm-preset-chip:hover { border-color: var(--sm-pink); background: rgba(236, 42, 139, .08); }

  /* Inputs */
  .sm-shell input, .sm-shell select {
    min-height: 40px;
    border-radius: 10px;
  }
  .sm-shell input:focus, .sm-shell select:focus {
    outline: none;
    border-color: var(--sm-violet);
    box-shadow: 0 0 0 3px rgba(124, 58, 237, .22);
  }
  .sm-shell button:focus-visible, .sm-shell a:focus-visible {
    outline: 2px solid var(--sm-violet);
    outline-offset: 2px;
  }
  .sm-shell .field a { color: var(--sm-violet) !important; }

  .sm-telemetry {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    padding: 10px 0;
    border-block: 1px dashed var(--border-strong);
    font-size: .77rem;
  }

  /* Test button row */
  .sm-body > .row-between { gap: 12px; }
  .sm-body > .row-between .btn.primary {
    flex: 1;
    display: inline-flex;
    justify-content: center;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    border: 0;
    border-radius: 12px;
    background: var(--sm-grad);
    color: #fff;
    font-weight: 700;
  }
  .sm-body > .row-between .btn.primary:hover:not(:disabled) { filter: brightness(1.1); }

  @media (prefers-reduced-motion: reduce) {
    .sm-spin, .sm-shell { animation: none !important; }
  }
`;

const PROVIDER_META: ProviderOptionMeta[] = [
  {
    id: "gemini",
    shortLabel: "Gemini",
    label: "Google Gemini",
    keyLabel: "Gemini API Key",
    keyPlaceholder: "AIza...",
    keyHelpUrl: "https://aistudio.google.com/apikey",
    keyHelpText: "Free tier at AI Studio",
    defaultModel: "gemini-3.5-flash-lite",
    presets: [
      "gemini-3.5-flash-lite",
      "gemini-4-hydrogen",
      "gemini-4-neon",
      "gemini-4-carbon",
    ],
    requiresApiKey: true,
    supportsPdf: true,
  },
  {
    id: "openai",
    shortLabel: "OpenAI",
    label: "OpenAI",
    keyLabel: "OpenAI API Key",
    keyPlaceholder: "sk-...",
    keyHelpUrl: "https://platform.openai.com/api-keys",
    keyHelpText: "OpenAI Platform",
    defaultModel: "gpt-4.1-mini",
    presets: ["gpt-4.1-mini", "gpt-4.1", "gpt-4o-mini", "gpt-4o", "o4-mini"],
    requiresApiKey: true,
    supportsPdf: true,
  },
  {
    id: "anthropic",
    shortLabel: "Claude",
    label: "Anthropic Claude",
    keyLabel: "Anthropic API Key",
    keyPlaceholder: "sk-ant-...",
    keyHelpUrl: "https://console.anthropic.com/settings/keys",
    keyHelpText: "Anthropic Console",
    defaultModel: "claude-sonnet-4-20250514",
    presets: [
      "claude-sonnet-4-20250514",
      "claude-3-7-sonnet-latest",
      "claude-3-5-haiku-latest",
    ],
    requiresApiKey: true,
    supportsPdf: true,
  },
  {
    id: "ollama",
    shortLabel: "Ollama",
    label: "Ollama (100% Local)",
    keyLabel: "",
    keyPlaceholder: "",
    defaultModel: "llama3.1:8b",
    presets: ["llama3.1:8b", "qwen2.5:14b", "mistral:7b", "gemma2:9b"],
    requiresApiKey: false,
    supportsPdf: false,
    defaultBaseUrl: "http://127.0.0.1:11434",
  },
  {
    id: "openai_compatible",
    shortLabel: "OpenAI-Compat",
    label: "OpenAI-Compatible (OpenRouter / Groq / DeepSeek / LM Studio)",
    keyLabel: "API Key (optional for local LM Studio / vLLM)",
    keyPlaceholder: "sk-or-... / gsk_... / sk-...",
    defaultModel: "deepseek-chat",
    presets: [
      "openai/gpt-4.1-mini",
      "anthropic/claude-sonnet-4",
      "llama-3.3-70b-versatile",
      "deepseek-chat",
      "mistral-large-latest",
    ],
    requiresApiKey: false,
    supportsPdf: false,
    defaultBaseUrl: "https://openrouter.ai/api/v1",
  },
];

const COMPAT_QUICK_FILLS = [
  {
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4.1-mini",
  },
  {
    name: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
  },
  {
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
  },
  {
    name: "Mistral",
    baseUrl: "https://api.mistral.ai/v1",
    model: "mistral-large-latest",
  },
  {
    name: "LM Studio",
    baseUrl: "http://127.0.0.1:1234/v1",
    model: "local-model",
  },
];

export const SettingsModal: React.FC<Props> = ({
  open,
  onClose,
  session,
  onChange,
  health,
  setupPrompt,
}) => {
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<LLMTestResult | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  const [liveModelsByProvider, setLiveModelsByProvider] = useState<
    Partial<Record<LLMProviderId, string[]>>
  >({});
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsStatus, setModelsStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const activeProvider: LLMProviderId = session.provider || "gemini";
  const meta =
    PROVIDER_META.find((p) => p.id === activeProvider) || PROVIDER_META[0];
  const envProvider = health?.providers?.[activeProvider];

  const currentApiKey = session.apiKeys[activeProvider] || "";
  const currentModel =
    session.models[activeProvider] ||
    envProvider?.default_model ||
    meta.defaultModel;
  const currentBaseUrl =
    session.baseUrls[activeProvider] ||
    envProvider?.default_base_url ||
    meta.defaultBaseUrl ||
    "";

  const refreshLiveModels = async (
    targetSession: SessionLLMConfig = session,
    forceRefresh = true
  ) => {
    const pid = targetSession.provider || "gemini";
    setModelsLoading(true);
    setModelsStatus(null);
    try {
      const res = await fetchProviderModels(targetSession, forceRefresh);
      if (res.reachable) {
        setLiveModelsByProvider((prev) => ({ ...prev, [pid]: res.models }));
        if (res.models.length > 0) {
          setModelsStatus(
            `Loaded ${res.models.length} live model(s) from ${meta.shortLabel
            }${res.from_cache ? " (cached)" : ""}.`
          );
          if (pid === "ollama" && !res.models.includes(currentModel)) {
            onChange({
              ...targetSession,
              models: { ...targetSession.models, ollama: res.models[0] },
            });
          }
        } else {
          setModelsStatus(
            pid === "ollama"
              ? "Connected to Ollama, no models pulled yet. Run `ollama pull llama3.1:8b`."
              : `Connected to ${meta.shortLabel}, no chat models returned.`
          );
        }
      } else {
        setModelsStatus(
          res.error ||
          (pid === "ollama"
            ? "Ollama unreachable. Start it with `ollama serve`."
            : `Could not fetch live models from ${meta.shortLabel}.`)
        );
      }
    } catch (err) {
      setModelsStatus(
        err instanceof Error ? err.message : "Could not fetch live models."
      );
    } finally {
      setModelsLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setModelsStatus(null);
    if (activeProvider === "ollama") {
      void refreshLiveModels(session, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeProvider]);

  if (!open) return null;

  const isProviderReadyInUI = (pid: LLMProviderId): boolean => {
    if (pid === "ollama") return true;
    const hasSessionKey = Boolean((session.apiKeys[pid] || "").trim());
    const envReady = Boolean(
      health?.providers?.[pid]?.configured ||
      (pid === "gemini" && health?.gemini_configured)
    );
    if (pid === "openai_compatible") {
      const bUrl = (
        session.baseUrls.openai_compatible ||
        health?.providers?.openai_compatible?.default_base_url ||
        ""
      ).trim();
      const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)/i.test(bUrl);
      return envReady || hasSessionKey || isLocal;
    }
    return envReady || hasSessionKey;
  };

  const liveModels = liveModelsByProvider[activeProvider] || [];
  const presetOptions = Array.from(
    new Set([...liveModels, ...(envProvider?.preset_models || meta.presets)])
  );

  const handleSelectProvider = (pid: LLMProviderId) => {
    setTestResult(null);
    setTestError(null);
    setShowKey(false);
    const pMeta = PROVIDER_META.find((p) => p.id === pid) || PROVIDER_META[0];
    const pEnv = health?.providers?.[pid];
    onChange({
      ...session,
      provider: pid,
      models: {
        ...session.models,
        [pid]:
          session.models[pid] || pEnv?.default_model || pMeta.defaultModel,
      },
      baseUrls:
        pid === "ollama" || pid === "openai_compatible"
          ? {
            ...session.baseUrls,
            [pid]:
              session.baseUrls[pid] ||
              pEnv?.default_base_url ||
              pMeta.defaultBaseUrl ||
              "",
          }
          : session.baseUrls,
    });
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    setTestError(null);
    try {
      const res = await testLLMConnection(session);
      setTestResult(res);
    } catch (err) {
      setTestError(
        err instanceof Error ? err.message : "Connection test failed."
      );
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="modal-card sm-shell"
        onClick={(e) => e.stopPropagation()}
      >
        <style>{SETTINGS_MODAL_CSS}</style>

        <div className="sm-hero">
          <div className="row" style={{ gap: 10 }}>
            <Sparkles size={19} color="#93c5fd" />
            <div>
              <h3 id="settings-modal-title">AI Engine &amp; Keys</h3>
              <div
                style={{ fontSize: "0.75rem", color: "var(--sidebar-muted)" }}
              >
                {meta.label} ·{" "}
                <span
                  style={{
                    fontFamily:
                      '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
                    color: "#dbeafe",
                  }}
                >
                  {currentModel}
                </span>
              </div>
            </div>
          </div>
          <button type="button" className="btn primary" onClick={onClose}>
            Done
          </button>
        </div>

        <div className="sm-body">
          {setupPrompt && (
            <div className="alert info" role="status" style={{ margin: 0 }}>
              {setupPrompt}
            </div>
          )}

          <div className="sm-privacy-note">
            <strong>Session-only keys:</strong> Backend <code>.env</code> keys
            win automatically if set. Keys pasted here stay in{" "}
            <code>sessionStorage</code>—cleared on tab close, never written to
            disk.
          </div>

          {/* Provider Tabs */}
          <div className="sm-tabs" role="tablist" aria-label="LLM Provider">
            {PROVIDER_META.map((p) => {
              const active = p.id === activeProvider;
              const ready = isProviderReadyInUI(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`sm-tab ${active ? "active" : ""}`}
                  onClick={() => handleSelectProvider(p.id)}
                >
                  <span
                    className={`status-dot ${ready ? "ok" : "warn"}`}
                    style={{ width: 7, height: 7 }}
                  />
                  {p.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Quick-fill chips for OpenAI-Compatible */}
          {activeProvider === "openai_compatible" && (
            <div>
              <div
                className="muted"
                style={{ fontSize: "0.75rem", marginBottom: 6 }}
              >
                Quick endpoint fill:
              </div>
              <div className="sm-presets">
                {COMPAT_QUICK_FILLS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    className="sm-preset-chip"
                    onClick={() => {
                      setTestResult(null);
                      setTestError(null);
                      onChange({
                        ...session,
                        baseUrls: {
                          ...session.baseUrls,
                          openai_compatible: preset.baseUrl,
                        },
                        models: {
                          ...session.models,
                          openai_compatible: preset.model,
                        },
                      });
                    }}
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Base URL */}
          {(activeProvider === "ollama" ||
            activeProvider === "openai_compatible") && (
              <label className="field">
                {activeProvider === "ollama"
                  ? "Ollama Base URL"
                  : "API Base URL (https:// or local http://127.0.0.1)"}
                <input
                  type="text"
                  placeholder={meta.defaultBaseUrl}
                  value={currentBaseUrl}
                  onChange={(e) => {
                    setTestResult(null);
                    setTestError(null);
                    onChange({
                      ...session,
                      baseUrls: {
                        ...session.baseUrls,
                        [activeProvider]: e.target.value,
                      },
                    });
                  }}
                />
              </label>
            )}

          {/* API Key */}
          {activeProvider !== "ollama" && (
            <label className="field">
              <div className="row-between">
                <span>{meta.keyLabel}</span>
                {meta.keyHelpUrl && (
                  <a
                    href={meta.keyHelpUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontSize: "0.75rem", color: "var(--royal)" }}
                  >
                    {meta.keyHelpText} ↗
                  </a>
                )}
              </div>
              <div className="row" style={{ gap: 6 }}>
                <input
                  type={showKey ? "text" : "password"}
                  style={{ flex: 1 }}
                  autoComplete="off"
                  placeholder={
                    envProvider?.configured
                      ? "Using backend .env key (leave blank to keep)"
                      : meta.keyPlaceholder
                  }
                  value={currentApiKey}
                  onChange={(e) => {
                    setTestResult(null);
                    setTestError(null);
                    onChange({
                      ...session,
                      apiKeys: {
                        ...session.apiKeys,
                        [activeProvider]: e.target.value,
                      },
                    });
                  }}
                />
                <button
                  type="button"
                  className="btn"
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                  onClick={() => setShowKey((s) => !s)}
                >
                  {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </label>
          )}

          {/* Model Picker + Live Refresh + Custom Model Entry */}
          <div className="grid-2" style={{ gap: 10 }}>
            <label className="field">
              <div className="row-between">
                <span>
                  {liveModels.length > 0
                    ? `Live Models (${liveModels.length})`
                    : "Preset / Live"}
                </span>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: "2px 7px", fontSize: "0.72rem" }}
                  disabled={modelsLoading}
                  onClick={() => void refreshLiveModels(session, true)}
                  title={`Fetch latest models from ${meta.shortLabel}`}
                >
                  <RefreshCw
                    size={11}
                    className={modelsLoading ? "sm-spin" : ""}
                  />
                  {modelsLoading ? "Fetching..." : "Refresh"}
                </button>
              </div>
              <select
                value={
                  presetOptions.includes(currentModel)
                    ? currentModel
                    : "__custom__"
                }
                onChange={(e) => {
                  if (e.target.value === "__custom__") return;
                  setTestResult(null);
                  setTestError(null);
                  onChange({
                    ...session,
                    models: {
                      ...session.models,
                      [activeProvider]: e.target.value,
                    },
                  });
                }}
              >
                {!presetOptions.includes(currentModel) && (
                  <option value="__custom__">Custom: {currentModel}</option>
                )}
                {presetOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              Model ID
              <input
                type="text"
                value={currentModel}
                placeholder={meta.defaultModel}
                onChange={(e) => {
                  setTestResult(null);
                  setTestError(null);
                  onChange({
                    ...session,
                    models: {
                      ...session.models,
                      [activeProvider]: e.target.value,
                    },
                  });
                }}
              />
            </label>
          </div>

          {modelsStatus && (
            <div className="muted" style={{ fontSize: "0.77rem", marginTop: -4 }}>
              {modelsStatus}
            </div>
          )}

          {/* Telemetry Bar */}
          <div className="sm-telemetry">
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              <span
                className={`badge ${meta.supportsPdf ? "matched" : "partial"}`}
              >
                {meta.supportsPdf ? "Scanned PDF OCR" : "Digital PDF / .tex"}
              </span>
              <span
                className="mono-tag"
                style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
              >
                <ShieldCheck size={12} />
                {activeProvider === "ollama" ? "Local Offline" : meta.shortLabel}
              </span>
            </div>
            <span
              className="row"
              style={{ gap: 5, color: "var(--muted)", fontSize: "0.75rem" }}
            >
              <Cpu size={13} />
              LaTeX:{" "}
              <strong style={{ color: "var(--text)" }}>
                {health?.latex_compiler || "None"}
              </strong>
            </span>
          </div>

          {/* Test Connection */}
          <div className="row-between">
            <button
              type="button"
              className="btn primary"
              disabled={testing}
              onClick={() => void handleTest()}
            >
              {testing ? (
                <>
                  <Loader2 size={14} className="sm-spin" />
                  Pinging Engine...
                </>
              ) : (
                "Test Connection"
              )}
            </button>
            <span className="muted" style={{ fontSize: "0.75rem" }}>
              Press <kbd>Esc</kbd> to close
            </span>
          </div>

          {testResult && (
            <div
              className={`alert ${testResult.ok ? "info" : "error"}`}
              role="status"
              style={{
                margin: 0,
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              {testResult.ok ? (
                <CheckCircle2 size={16} />
              ) : (
                <XCircle size={16} />
              )}
              <span>{testResult.detail}</span>
            </div>
          )}

          {testError && (
            <div
              className="alert error"
              role="alert"
              style={{
                margin: 0,
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <XCircle size={16} />
              <span>{testError}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};