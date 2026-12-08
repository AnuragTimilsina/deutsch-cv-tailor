import type {
  ActivityLogEntry,
  AnalyzeResponse,
  ApplicationRecord,
  ApplicationSummary,
  ATSOptimizeResponse,
  ATSScoreReport,
  ATSSuggestion,
  GermanCVOptions,
  HealthStatus,
  LanguageMode,
  LatexTemplateSpec,
  LayoutStyleOptions,
  MasterCV,
  ParsedJobRequirements,
  PastedJobInput,
  ProfileBundle,
  QAMemoryEntry,
  QuestionnaireAnswer,
  RenderPreviewResponse,
  SessionGeminiConfig,
  SideCV,
  SingleLanguage,
  TailoredCV,
  TailorResponse,
} from "../types";

function buildHeaders(
  session: SessionGeminiConfig,
  isJson = true
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (isJson) {
    headers["Content-Type"] = "application/json";
  }
  if (session.apiKey.trim()) {
    headers["X-Gemini-Api-Key"] = session.apiKey.trim();
  }
  if (session.model.trim()) {
    headers["X-Gemini-Model"] = session.model.trim();
  }
  return headers;
}

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // ignore parse error
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

export async function fetchHealth(): Promise<HealthStatus> {
  return handleJson<HealthStatus>(await fetch("/api/health"));
}

export async function fetchTemplates(): Promise<LatexTemplateSpec[]> {
  return handleJson<LatexTemplateSpec[]>(await fetch("/api/templates"));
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
    await fetch("/api/profile/photo", {
      method: "POST",
      body: form,
    })
  );
}

export async function deleteProfilePhoto(): Promise<{ has_photo: boolean }> {
  return handleJson(
    await fetch("/api/profile/photo", { method: "DELETE" })
  );
}

export async function renderTemplatePreview(payload: {
  application_id?: string;
  tailored_cv: TailoredCV;
  german_options: GermanCVOptions;
  layout_options: LayoutStyleOptions;
}): Promise<RenderPreviewResponse> {
  return handleJson<RenderPreviewResponse>(
    await fetch("/api/render", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

export async function fetchLogs(limit = 50): Promise<ActivityLogEntry[]> {
  return handleJson<ActivityLogEntry[]>(await fetch(`/api/logs?limit=${limit}`));
}

export async function clearLogs(): Promise<void> {
  await handleJson(await fetch("/api/logs", { method: "DELETE" }));
}

export async function fetchProfile(): Promise<ProfileBundle> {
  return handleJson<ProfileBundle>(await fetch("/api/profile"));
}

export async function saveMasterCV(cv: MasterCV): Promise<MasterCV> {
  return handleJson<MasterCV>(
    await fetch("/api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cv),
    })
  );
}

export async function importMasterCVFile(
  file: File,
  session: SessionGeminiConfig,
  signal?: AbortSignal
): Promise<MasterCV> {
  const form = new FormData();
  form.append("file", file);
  form.append("save", "true");

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 75000);
  const onExternalAbort = () => controller.abort();
  signal?.addEventListener("abort", onExternalAbort);

  try {
    const res = await fetch("/api/profile/import", {
      method: "POST",
      headers: buildHeaders(session, false),
      body: form,
      signal: controller.signal,
    });
    return await handleJson<MasterCV>(res);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      if (signal?.aborted) {
        throw new Error("Import cancelled by user.");
      }
      throw new Error(
        "Import timed out after 75s. Check that the FastAPI backend is running, your GEMINI_API_KEY is valid, and retry."
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener("abort", onExternalAbort);
  }
}

export async function uploadSideCVFile(
  label: string,
  file: File,
  session: SessionGeminiConfig
): Promise<SideCV> {
  const form = new FormData();
  form.append("label", label);
  form.append("file", file);
  return handleJson<SideCV>(
    await fetch("/api/profile/side-cvs/upload", {
      method: "POST",
      headers: buildHeaders(session, false),
      body: form,
    })
  );
}

export async function createSideCVText(
  label: string,
  content: string
): Promise<SideCV> {
  return handleJson<SideCV>(
    await fetch("/api/profile/side-cvs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label, content, source_type: "text", active: true }),
    })
  );
}

export async function toggleSideCV(
  id: string,
  active: boolean
): Promise<SideCV> {
  return handleJson<SideCV>(
    await fetch(`/api/profile/side-cvs/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active }),
    })
  );
}

export async function deleteSideCV(id: string): Promise<void> {
  await handleJson(await fetch(`/api/profile/side-cvs/${id}`, { method: "DELETE" }));
}

export async function updateQAMemory(
  id: string,
  answer: string
): Promise<QAMemoryEntry> {
  return handleJson<QAMemoryEntry>(
    await fetch(`/api/profile/qa-memory/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answer }),
    })
  );
}

export async function deleteQAMemory(id: string): Promise<void> {
  await handleJson(
    await fetch(`/api/profile/qa-memory/${id}`, { method: "DELETE" })
  );
}

export async function fetchApplications(): Promise<ApplicationSummary[]> {
  return handleJson<ApplicationSummary[]>(await fetch("/api/applications"));
}

export async function fetchApplication(id: string): Promise<ApplicationRecord> {
  return handleJson<ApplicationRecord>(await fetch(`/api/applications/${id}`));
}

export async function patchApplication(
  id: string,
  payload: { custom_title?: string; pinned?: boolean }
): Promise<ApplicationRecord> {
  return handleJson<ApplicationRecord>(
    await fetch(`/api/applications/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

export async function deleteApplication(id: string): Promise<void> {
  await handleJson(
    await fetch(`/api/applications/${id}`, { method: "DELETE" })
  );
}

export async function analyzeJob(
  payload: {
    job: PastedJobInput;
    master_cv: MasterCV;
    language_mode: LanguageMode;
  },
  session: SessionGeminiConfig,
  signal?: AbortSignal
): Promise<AnalyzeResponse> {
  return handleJson<AnalyzeResponse>(
    await fetch("/api/analyze", {
      method: "POST",
      headers: buildHeaders(session),
      body: JSON.stringify(payload),
      signal,
    })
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
  },
  session: SessionGeminiConfig,
  signal?: AbortSignal
): Promise<TailorResponse> {
  return handleJson<TailorResponse>(
    await fetch("/api/tailor", {
      method: "POST",
      headers: buildHeaders(session),
      body: JSON.stringify(payload),
      signal,
    })
  );
}

export async function runATSCheck(
  payload: {
    application_id: string;
    job_requirements: ParsedJobRequirements;
    tailored_cv: TailoredCV;
    baseline_score?: number | null;
    german_options: GermanCVOptions;
  },
  session: SessionGeminiConfig
): Promise<ATSScoreReport> {
  return handleJson<ATSScoreReport>(
    await fetch("/api/ats-check", {
      method: "POST",
      headers: buildHeaders(session),
      body: JSON.stringify(payload),
    })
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
  },
  session: SessionGeminiConfig,
  signal?: AbortSignal
): Promise<ATSOptimizeResponse> {
  return handleJson<ATSOptimizeResponse>(
    await fetch("/api/ats-optimize", {
      method: "POST",
      headers: buildHeaders(session),
      body: JSON.stringify(payload),
      signal,
    })
  );
}

export async function exportCVBlob(payload: {
  application_id?: string;
  tailored_cvs: Record<string, TailoredCV>;
  latex_overrides?: Record<string, string>;
  german_options: GermanCVOptions;
  layout_options?: LayoutStyleOptions;
  format: "pdf" | "tex" | "zip";
  language?: SingleLanguage;
}): Promise<Blob> {
  const res = await fetch("/api/export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let detail = `Export failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // ignore
    }
    throw new Error(detail);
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
  const res = await fetch("/api/export/compile-tex", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    let info: LatexCompileErrorInfo = {
      message: `LaTeX compilation failed (${res.status})`,
      compiler: "unknown",
      errorLine: null,
      fullLog: "",
    };
    try {
      const body = await res.json();
      if (body?.detail && typeof body.detail === "object") {
        info = {
          message: String(body.detail.message || info.message),
          compiler: String(body.detail.compiler || "unknown"),
          errorLine:
            typeof body.detail.error_line === "number"
              ? body.detail.error_line
              : null,
          fullLog: String(body.detail.full_log || ""),
        };
      } else if (body?.detail) {
        info.message = String(body.detail);
        info.fullLog = String(body.detail);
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
