import {
    DEFAULT_LLM_SESSION,
    LLM_SESSION_STORAGE_KEY,
    VALID_PROVIDERS,
} from "../constants/appDefaults";
import type { HealthStatus, LLMProviderId, SessionLLMConfig } from "../types";

/** Fault-tolerant sessionStorage wrapper (handles private browsing & quota errors). */
export const sessionStore = {
    get(key: string): string | null {
        try {
            return window.sessionStorage.getItem(key);
        } catch {
            return null;
        }
    },
    set(key: string, value: string): void {
        try {
            window.sessionStorage.setItem(key, value);
        } catch {
            // Ignore storage errors
        }
    },
};

/** Hydrates the saved LLM session config, falling back safely on malformed JSON. */
export function loadStoredLLMSession(): SessionLLMConfig {
    const raw = sessionStore.get(LLM_SESSION_STORAGE_KEY);
    if (!raw) return DEFAULT_LLM_SESSION;

    try {
        const parsed = JSON.parse(raw) as Partial<SessionLLMConfig>;
        if (!parsed || typeof parsed !== "object") return DEFAULT_LLM_SESSION;

        const provider = VALID_PROVIDERS.includes(parsed.provider as LLMProviderId)
            ? (parsed.provider as LLMProviderId)
            : "gemini";

        return {
            provider,
            apiKeys:
                parsed.apiKeys && typeof parsed.apiKeys === "object"
                    ? parsed.apiKeys
                    : {},
            models:
                parsed.models && typeof parsed.models === "object" ? parsed.models : {},
            baseUrls:
                parsed.baseUrls && typeof parsed.baseUrls === "object"
                    ? { ...DEFAULT_LLM_SESSION.baseUrls, ...parsed.baseUrls }
                    : { ...DEFAULT_LLM_SESSION.baseUrls },
        };
    } catch {
        return DEFAULT_LLM_SESSION;
    }
}

/** Fills missing model/base-URL slots from backend /health defaults on first load. */
export function mergeBackendDefaults(
    current: SessionLLMConfig,
    health: HealthStatus
): SessionLLMConfig {
    const nextModels = { ...current.models };
    const nextBaseUrls = { ...current.baseUrls };

    if (health.providers) {
        for (const pid of Object.keys(health.providers) as LLMProviderId[]) {
            const info = health.providers[pid];
            if (info?.default_model && !nextModels[pid]) {
                nextModels[pid] = info.default_model;
            }
            if (info?.default_base_url && !nextBaseUrls[pid]) {
                nextBaseUrls[pid] = info.default_base_url;
            }
        }
    } else if (health.default_model) {
        nextModels.gemini = health.default_model;
    }

    return {
        ...current,
        provider: health.default_provider || "gemini",
        models: nextModels,
        baseUrls: nextBaseUrls,
    };
}

/** Returns true when the active provider has a session key, env key, or local endpoint. */
export function checkProviderReady(
    sess: SessionLLMConfig,
    health: HealthStatus | null
): boolean {
    const pid = sess.provider || "gemini";
    if (pid === "ollama") return true;
    if ((sess.apiKeys[pid] || "").trim()) return true;

    const envConfigured = Boolean(
        health?.providers?.[pid]?.configured ||
        (pid === "gemini" && health?.gemini_configured)
    );
    if (envConfigured) return true;

    if (pid === "openai_compatible") {
        const baseUrl = (
            sess.baseUrls.openai_compatible ||
            health?.providers?.openai_compatible?.default_base_url ||
            ""
        ).trim();
        return /^http:\/\/(127\.0\.0\.1|localhost)/i.test(baseUrl);
    }

    return false;
}

/** Maps elapsed seconds onto a 1..4 progress stage using cumulative thresholds. */
export function computeStage(
    elapsedSeconds: number,
    [t2, t3, t4]: [number, number, number]
): 1 | 2 | 3 | 4 {
    if (elapsedSeconds < t2) return 1;
    if (elapsedSeconds < t3) return 2;
    if (elapsedSeconds < t4) return 3;
    return 4;
}