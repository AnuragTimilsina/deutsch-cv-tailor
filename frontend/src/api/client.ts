import type {
  ActivityLogEntry,
  AnalyzeResponse,
  ApplicationRecord,
  ApplicationSummary,
  ATSOptimizeResponse,
  ATSSuggestion,
  GermanCVOptions,
  HealthStatus,
  LanguageMode,
  LatexTemplateSpec,
  LayoutStyleOptions,
  LLMTestResult,
  MasterCV,
  OllamaModelsResponse,
  ParsedJobRequirements,
  PastedJobInput,
  ProfileBundle,
  ProviderModelsResponse,
  QAMemoryEntry,
  QuestionnaireAnswer,
  RenderPreviewResponse,
  SessionLLMConfig,
  SideCV,
  SingleLanguage,
  TailoredCV,
  TailorResponse,
} from "../types";

const API_BASE = ((import.meta.env.VITE_API_BASE as string | undefined) || "").replace(
  /\/$/,
  ""
);

const CSRF_HEADER: Record<string, string> = {
  "X-Requested-With": "DeutschCVTailor",
};

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export function buildApiAssetUrl(path: string): string {
  return apiUrl(path);
}

function buildHeaders(
  session?: SessionLLMConfig,
  isJson = true,
  isMutating = true
): Record<string, string> {
  const headers: Record<string, string> = isMutating ? { ...CSRF_HEADER } : {};
  if (isJson) {
    headers["Content-Type"] = "application/json";
  }
  if (session) {
    const provider = session.provider || "gemini";
    headers["X-LLM-Provider"] = provider;
    const apiKey = (session.apiKeys[provider] || "").trim();
    const model = (session.models[provider] || "").trim();
    const baseUrl = (session.baseUrls[provider] || "").trim();
    if (apiKey) {
      headers["X-LLM-Api-Key"] = apiKey;
    }
    if (model) {
      headers["X-LLM-Model"] = model;
    }
    if (baseUrl && (provider === "ollama" || provider === "openai_compatible")) {
      headers["X-LLM-Base-Url"] = baseUrl;
    }
  }
  return headers;
}

function formatFastApiDetail(detail: unknown, fallback: string): string {
  if (!detail) return fallback;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const parts = detail
      .map((item) => {
        if (item && typeof item === "object") {
          const rec = item as { loc?: unknown[]; msg?: string };
          const field = Array.isArray(rec.loc)
            ? rec.loc.filter((p) => p !== "body").join(".")
            : "";
          const msg = rec.msg || JSON.stringify(item);
          return field ? `${field}: ${msg}` : msg;
        }
        return String(item);
      })
      .filter(Boolean);
    return parts.length > 0 ? parts.join("; ") : fallback;
  }
  if (typeof detail === "object" && "message" in (detail as Record<string, unknown>)) {
    return String((detail as { message: unknown }).message);
  }
  return String(detail);
}

async function extractResponseError(res: Response, fallbackPrefix: string): Promise<string> {
  const fallback = `${fallbackPrefix} (${res.status})`;
  try {
    const body = await res.json();
    return formatFastApiDetail(body?.detail, fallback);
  } catch {
    return fallback;
  }
}

async function safeFetch(
  input: string,
  init?: RequestInit,
  timeoutMs?: number
): Promise<Response> {
  let controller: AbortController | null = null;
  let timer: number | null = null;
  let externalSignal: AbortSignal | null = null;
  let onExternalAbort: (() => void) | null = null;

  const finalInit: RequestInit = { ...init };

  if (timeoutMs && timeoutMs > 0) {
    controller = new AbortController();
    externalSignal = init?.signal ?? null;
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        onExternalAbort = () => controller?.abort();
        externalSignal.addEventListener("abort", onExternalAbort);
      }
    }
    timer = window.setTimeout(() => controller?.abort(), timeoutMs);
    finalInit.signal = controller.signal;
  }

  try {
    return await fetch(apiUrl(input), finalInit);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      if (externalSignal?.aborted) {
        throw err;
      }
      throw new Error(
        `Request timed out after ${Math.round((timeoutMs || 0) / 1000)}s — the AI provider did not respond in time. Try switching models/providers or check Diagnostics Log.`
      );
    }
    if (err instanceof TypeError) {
      throw new Error(
        "Cannot reach the Deutsch CV Tailor backend (http://127.0.0.1:8000). Check that the server is running."
      );
    }
    throw err;
  } finally {
    if (timer !== null) window.clearTimeout(timer);
    if (externalSignal && onExternalAbort) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(await extractResponseError(res, "Request failed"));
  }
  return (await res.json()) as T;
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthStatus> {
  return handleJson<HealthStatus>(await safeFetch("/api/health", { signal }, 15_000));
}

export async function fetchTemplates(
  signal?: AbortSignal
): Promise<LatexTemplateSpec[]> {
  return handleJson<LatexTemplateSpec[]>(
    await safeFetch("/api/templates", { signal }, 15_000)
  );
}

export async function uploadProfilePhoto(
  file: Blob,
  filename: string,
  aspect: "portrait" | "square"
): Promise<{ has_photo: boolean; size_bytes: number; aspect: string }> {
  const form = new FormData();
  form.append("file", file, filename);
  form.append("aspect", aspect);
  return handleJson(
    await safeFetch(
      "/api/profile/photo",
      {
        method: "POST",
        headers: buildHeaders(undefined, false, true),
        body: form,
      },
      30_000
    )
  );
}

export async function deleteProfilePhoto(): Promise<{ has_photo: boolean }> {
  return handleJson(
    await safeFetch(
      "/api/profile/photo",
      { method: "DELETE", headers: buildHeaders(undefined, false, true) },
      15_000
    )
  );
}

export async function renderTemplatePreview(
  payload: {
    application_id?: string;
    tailored_cv: TailoredCV;
    german_options: GermanCVOptions;
    layout_options: LayoutStyleOptions;
  },
  signal?: AbortSignal
): Promise<RenderPreviewResponse> {
  return handleJson<RenderPreviewResponse>(
    await safeFetch(
      "/api/render",
      {
        method: "POST",
        headers: buildHeaders(undefined, true, true),
        body: JSON.stringify(payload),
        signal,
      },
      30_000
    )
  );
}

export async function fetchLogs(
  limit = 50,
  signal?: AbortSignal
): Promise<ActivityLogEntry[]> {
  return handleJson<ActivityLogEntry[]>(
    await safeFetch(`/api/logs?limit=${encodeURIComponent(String(limit))}`, { signal }, 15_000)
  );
}

export async function clearLogs(): Promise<void> {
  await handleJson(
    await safeFetch(
      "/api/logs",
      { method: "DELETE", headers: buildHeaders(undefined, false, true) },
      15_000
    )
  );
}

export async function fetchProfile(signal?: AbortSignal): Promise<ProfileBundle> {
  return handleJson<ProfileBundle>(await safeFetch("/api/profile", { signal }, 15_000));
}

export async function saveMasterCV(cv: MasterCV): Promise<MasterCV> {
  return handleJson<MasterCV>(
    await safeFetch(
      "/api/profile",
      {
        method: "PUT",
        headers: buildHeaders(undefined, true, true),
        body: JSON.stringify(cv),
      },
      30_000
    )
  );
}

export async function importMasterCVFile(
  file: File,
  session: SessionLLMConfig,
  signal?: AbortSignal
): Promise<MasterCV> {
  const form = new FormData();
  form.append("file", file);
  form.append("save", "true");

  const res = await safeFetch(
    "/api/profile/import",
    {
      method: "POST",
      headers: buildHeaders(session, false, true),
      body: form,
      signal,
    },
    90_000
  );
  return handleJson<MasterCV>(res);
}

export async function uploadSideCVFile(
  label: string,
  file: File,
  session: SessionLLMConfig
): Promise<SideCV> {
  const form = new FormData();
  form.append("label", label);
  form.append("file", file);
  return handleJson<SideCV>(
    await safeFetch(
      "/api/profile/side-cvs/upload",
      {
        method: "POST",
        headers: buildHeaders(session, false, true),
        body: form,
      },
      90_000
    )
  );
}

export async function createSideCVText(
  label: string,
  content: string
): Promise<SideCV> {
  return handleJson<SideCV>(
    await safeFetch(
      "/api/profile/side-cvs",
      {
        method: "POST",
        headers: buildHeaders(undefined, true, true),
        body: JSON.stringify({ label, content, source_type: "text", active: true }),
      },
      30_000
    )
  );
}

export async function toggleSideCV(id: string, active: boolean): Promise<SideCV> {
  return handleJson<SideCV>(
    await safeFetch(
      `/api/profile/side-cvs/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: buildHeaders(undefined, true, true),
        body: JSON.stringify({ active }),
      },
      15_000
    )
  );
}

export async function deleteSideCV(id: string): Promise<void> {
  await handleJson(
    await safeFetch(
      `/api/profile/side-cvs/${encodeURIComponent(id)}`,
      { method: "DELETE", headers: buildHeaders(undefined, false, true) },
      15_000
    )
  );
}

export async function updateQAMemory(
  id: string,
  answer: string
): Promise<QAMemoryEntry> {
  return handleJson<QAMemoryEntry>(
    await safeFetch(
      `/api/profile/qa-memory/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: buildHeaders(undefined, true, true),
        body: JSON.stringify({ answer }),
      },
      15_000
    )
  );
}

export async function deleteQAMemory(id: string): Promise<void> {
  await handleJson(
    await safeFetch(
      `/api/profile/qa-memory/${encodeURIComponent(id)}`,
      { method: "DELETE", headers: buildHeaders(undefined, false, true) },
      15_000
    )
  );
}

export async function fetchApplications(
  signal?: AbortSignal
): Promise<ApplicationSummary[]> {
  return handleJson<ApplicationSummary[]>(
    await safeFetch("/api/applications", { signal }, 15_000)
  );
}

export async function fetchApplication(
  id: string,
  signal?: AbortSignal
): Promise<ApplicationRecord> {
  return handleJson<ApplicationRecord>(
    await safeFetch(`/api/applications/${encodeURIComponent(id)}`, { signal }, 15_000)
  );
}

export async function patchApplication(
  id: string,
  payload: { custom_title?: string; pinned?: boolean }
): Promise<ApplicationRecord> {
  return handleJson<ApplicationRecord>(
    await safeFetch(
      `/api/applications/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: buildHeaders(undefined, true, true),
        body: JSON.stringify(payload),
      },
      15_000
    )
  );
}

export async function deleteApplication(id: string): Promise<void> {
  await handleJson(
    await safeFetch(
      `/api/applications/${encodeURIComponent(id)}`,
      { method: "DELETE", headers: buildHeaders(undefined, false, true) },
      15_000
    )
  );
}

export async function analyzeJob(
  payload: {
    job: PastedJobInput;
    master_cv: MasterCV;
    language_mode: LanguageMode;
  },
  session: SessionLLMConfig,
  signal?: AbortSignal
): Promise<AnalyzeResponse> {
  return handleJson<AnalyzeResponse>(
    await safeFetch(
      "/api/analyze",
      {
        method: "POST",
        headers: buildHeaders(session, true, true),
        body: JSON.stringify(payload),
        signal,
      },
      120_000
    )
  );
}

export async function tailorCV(
  payload: {
    application_id: string;
    job: PastedJobInput;
    job_requirements: ParsedJobRequirements;
    language_mode: LanguageMode;
    master_cv: MasterCV;
    answers: QuestionnaireAnswer[];
    save_answers_to_memory: boolean;
    baseline_ats_score: number;
    german_options: GermanCVOptions;
    layout_options?: LayoutStyleOptions;
  },
  session: SessionLLMConfig,
  signal?: AbortSignal
): Promise<TailorResponse> {
  return handleJson<TailorResponse>(
    await safeFetch(
      "/api/tailor",
      {
        method: "POST",
        headers: buildHeaders(session, true, true),
        body: JSON.stringify(payload),
        signal,
      },
      180_000
    )
  );
}

export async function optimizeATS(
  payload: {
    application_id: string;
    job_requirements: ParsedJobRequirements;
    master_cv: MasterCV;
    tailored_cv: TailoredCV;
    accepted_suggestion_ids: string[];
    all_suggestions: ATSSuggestion[];
    baseline_score?: number | null;
    german_options: GermanCVOptions;
    layout_options?: LayoutStyleOptions;
  },
  session: SessionLLMConfig,
  signal?: AbortSignal
): Promise<ATSOptimizeResponse> {
  return handleJson<ATSOptimizeResponse>(
    await safeFetch(
      "/api/ats-optimize",
      {
        method: "POST",
        headers: buildHeaders(session, true, true),
        body: JSON.stringify(payload),
        signal,
      },
      150_000
    )
  );
}

export async function exportCVBlob(
  payload: {
    application_id?: string;
    tailored_cvs: Partial<Record<SingleLanguage, TailoredCV>>;
    latex_overrides?: Partial<Record<SingleLanguage, string>>;
    german_options: GermanCVOptions;
    layout_options?: LayoutStyleOptions;
    format: "pdf" | "tex" | "zip";
    language?: SingleLanguage;
  },
  signal?: AbortSignal
): Promise<Blob> {
  const res = await safeFetch(
    "/api/export",
    {
      method: "POST",
      headers: buildHeaders(undefined, true, true),
      body: JSON.stringify(payload),
      signal,
    },
    120_000
  );
  if (!res.ok) {
    throw new Error(await extractResponseError(res, "Export failed"));
  }
  return await res.blob();
}

export interface LatexCompileErrorInfo {
  message: string;
  compiler: string;
  errorLine: number | null;
  fullLog: string;
}

export class LatexCompileError extends Error {
  info: LatexCompileErrorInfo;
  constructor(info: LatexCompileErrorInfo) {
    super(info.message);
    this.name = "LatexCompileError";
    this.info = info;
  }
}

export interface CompileLatexResult {
  blob: Blob;
  cached: boolean;
  durationMs: number;
  engine: string;
}

export async function compileLatexBlob(
  payload: {
    application_id?: string;
    language: SingleLanguage;
    latex_source: string;
    layout_options?: LayoutStyleOptions;
  },
  signal?: AbortSignal
): Promise<CompileLatexResult> {
  const res = await safeFetch(
    "/api/export/compile-tex",
    {
      method: "POST",
      headers: buildHeaders(undefined, true, true),
      body: JSON.stringify(payload),
      signal,
    },
    100_000
  );
  if (!res.ok) {
    let info: LatexCompileErrorInfo = {
      message: `LaTeX compilation failed (${res.status})`,
      compiler: "unknown",
      errorLine: null,
      fullLog: "",
    };
    try {
      const body = await res.json();
      if (
        body?.detail &&
        typeof body.detail === "object" &&
        !Array.isArray(body.detail) &&
        body.detail.error_type === "latex_compile_error"
      ) {
        info = {
          message: String(body.detail.message || info.message),
          compiler: String(body.detail.compiler || "unknown"),
          errorLine:
            typeof body.detail.error_line === "number"
              ? body.detail.error_line
              : null,
          fullLog: String(body.detail.full_log || ""),
        };
      } else {
        const msg = formatFastApiDetail(body?.detail, info.message);
        info.message = msg;
        info.fullLog = msg;
      }
    } catch {
      // ignore parse failure
    }
    throw new LatexCompileError(info);
  }
  const blob = await res.blob();
  const cached = res.headers.get("X-Compile-Cached") === "true";
  const durationMs = Number(res.headers.get("X-Compile-Ms") || "0") || 0;
  const engine = res.headers.get("X-Compile-Engine") || "tectonic";
  return { blob, cached, durationMs, engine };
}

export async function testLLMConnection(
  session: SessionLLMConfig
): Promise<LLMTestResult> {
  const res = await safeFetch(
    apiUrl("/api/llm/test"),
    {
      method: "POST",
      headers: buildHeaders(session, false, true),
    },
    45_000
  );
  if (!res.ok) {
    throw new Error(await extractResponseError(res, "Connection test failed"));
  }
  return (await res.json()) as LLMTestResult;
}

export async function fetchOllamaModels(
  baseUrl?: string
): Promise<OllamaModelsResponse> {
  const qs = baseUrl?.trim()
    ? `?base_url=${encodeURIComponent(baseUrl.trim())}`
    : "";
  const res = await safeFetch(
    apiUrl(`/api/llm/ollama-models${qs}`),
    { method: "GET" },
    10_000
  );
  if (!res.ok) {
    throw new Error(await extractResponseError(res, "Could not query Ollama"));
  }
  return (await res.json()) as OllamaModelsResponse;
}

export async function fetchProviderModels(
  session: SessionLLMConfig,
  refresh = false
): Promise<ProviderModelsResponse> {
  const params = new URLSearchParams();
  params.set("provider", session.provider);
  if (refresh) params.set("refresh", "true");
  const baseUrl = (session.baseUrls[session.provider] || "").trim();
  if (
    baseUrl &&
    (session.provider === "ollama" || session.provider === "openai_compatible")
  ) {
    params.set("base_url", baseUrl);
  }
  const res = await safeFetch(
    apiUrl(`/api/llm/models?${params.toString()}`),
    {
      method: "GET",
      headers: buildHeaders(session, false, false),
    },
    12_000
  );
  if (!res.ok) {
    throw new Error(
      await extractResponseError(res, "Could not fetch live models")
    );
  }
  return (await res.json()) as ProviderModelsResponse;
}
