import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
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

const PROVIDER_META: ProviderOptionMeta[] = [
  {
    id: "gemini",
    shortLabel: "Gemini",
    label: "Google Gemini",
    keyLabel: "Gemini API Key",
    keyPlaceholder: "AIza...",
    keyHelpUrl: "https://aistudio.google.com/apikey",
    keyHelpText: "Free tier available at Google AI Studio",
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
    keyHelpText: "Get a key at OpenAI Platform",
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
    keyHelpText: "Get a key at Anthropic Console",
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
    shortLabel: "Ollama (Local)",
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
    keyLabel: "API Key (leave blank for local LM Studio / vLLM)",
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
    name: "LM Studio (Local)",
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
            `Loaded ${res.models.length} live model(s) from ${meta.shortLabel}${res.from_cache ? " (cached)" : ""}.`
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
              ? "Connected to Ollama, but no models are installed yet. Run `ollama pull llama3.1:8b`."
              : `Connected to ${meta.shortLabel}, but no chat models were returned.`
          );
        }
      } else {
        setModelsStatus(
          res.error ||
            (pid === "ollama"
              ? "Ollama is not reachable. Start it with `ollama serve`."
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
    new Set([
      ...liveModels,
      ...(envProvider?.preset_models || meta.presets),
    ])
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
        className="modal-card"
        style={{ maxWidth: 580, width: "94vw" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row-between" style={{ marginBottom: 12 }}>
          <div className="row" style={{ gap: 8 }}>
            <Sparkles size={18} color="#4f46e5" />
            <h3 id="settings-modal-title" style={{ margin: 0 }}>
              AI Provider &amp; API Key Settings
            </h3>
          </div>
          <button type="button" className="btn" onClick={onClose}>
            Done
          </button>
        </div>

        {setupPrompt && (
          <div className="alert info" role="status" style={{ marginBottom: 12 }}>
            {setupPrompt}
          </div>
        )}

        <p className="muted" style={{ marginTop: 0, fontSize: "0.84rem" }}>
          Choose any AI provider below. Backend <code>.env</code> keys are used
          automatically when configured. Keys pasted here stay in your browser{" "}
          <code>sessionStorage</code> (survive page refresh, cleared when you
          close this tab, never written to disk).
        </p>

        {/* Provider Selector Pills */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 6,
            marginBottom: 14,
          }}
          role="tablist"
          aria-label="LLM Provider"
        >
          {PROVIDER_META.map((p) => {
            const active = p.id === activeProvider;
            const ready = isProviderReadyInUI(p.id);
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`btn ${active ? "primary" : ""}`}
                style={{ padding: "6px 11px", fontSize: "0.8rem" }}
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

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Quick-fill chips for OpenAI-Compatible */}
          {activeProvider === "openai_compatible" && (
            <div>
              <div
                className="muted"
                style={{ fontSize: "0.76rem", marginBottom: 6 }}
              >
                Quick-fill preset endpoint:
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {COMPAT_QUICK_FILLS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    className="btn"
                    style={{ padding: "4px 9px", fontSize: "0.75rem" }}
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

          {/* Base URL input for Ollama & OpenAI-Compatible */}
          {(activeProvider === "ollama" ||
            activeProvider === "openai_compatible") && (
            <label className="field">
              {activeProvider === "ollama"
                ? "Ollama Base URL"
                : "API Base URL (must be https:// or local http://127.0.0.1)"}
              <div className="row" style={{ gap: 6 }}>
                <input
                  type="text"
                  style={{ flex: 1 }}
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
              </div>
            </label>
          )}

          {/* API Key Input (hidden for Ollama) */}
          {activeProvider !== "ollama" && (
            <label className="field">
              <div className="row-between">
                <span>{meta.keyLabel}</span>
                {meta.keyHelpUrl && (
                  <a
                    href={meta.keyHelpUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontSize: "0.75rem" }}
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
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label className="field">
              <div className="row-between">
                <span>
                  {liveModels.length > 0
                    ? `Live Models (${liveModels.length})`
                    : "Preset / Live Models"}
                </span>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: "2px 7px", fontSize: "0.72rem" }}
                  disabled={modelsLoading}
                  onClick={() => void refreshLiveModels(session, true)}
                  title={`Fetch latest available models directly from ${meta.shortLabel}`}
                >
                  <RefreshCw
                    size={11}
                    className={modelsLoading ? "spin" : ""}
                  />
                  {modelsLoading ? "Fetching..." : "Refresh Live"}
                </button>
              </div>
              <select
                value={
                  presetOptions.includes(currentModel) ? currentModel : "__custom__"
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
              Model ID (editable)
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
            <div className="muted" style={{ fontSize: "0.78rem", marginTop: -6 }}>
              {modelsStatus}
            </div>
          )}

          {/* Capabilities & Privacy Badges */}
          <div
            className="row"
            style={{ gap: 8, flexWrap: "wrap", fontSize: "0.78rem" }}
          >
            <span
              className={`badge ${meta.supportsPdf ? "matched" : "partial"}`}
            >
              {meta.supportsPdf
                ? "Scanned PDF OCR: Supported"
                : "Digital PDF & .tex only (no scanned PDF OCR)"}
            </span>
            <span
              className={`badge ${
                activeProvider === "ollama" ? "matched" : "info"
              }`}
              style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
            >
              <ShieldCheck size={12} />
              {activeProvider === "ollama"
                ? "100% Local & Offline Inference"
                : `Cloud API (${meta.shortLabel})`}
            </span>
          </div>

          {/* Test Connection Row */}
          <div className="row-between" style={{ marginTop: 2 }}>
            <button
              type="button"
              className="btn primary"
              disabled={testing}
              onClick={() => void handleTest()}
            >
              {testing ? (
                <>
                  <Loader2 size={14} className="spin" />
                  Testing Connection...
                </>
              ) : (
                "Test Connection"
              )}
            </button>

            <span className="muted" style={{ fontSize: "0.76rem" }}>
              LaTeX:{" "}
              <strong>{health?.latex_compiler || "Not detected"}</strong>
            </span>
          </div>

          {testResult && (
            <div
              className={`alert ${testResult.ok ? "info" : "error"}`}
              role="status"
              style={{
                marginBottom: 0,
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
                marginBottom: 0,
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
