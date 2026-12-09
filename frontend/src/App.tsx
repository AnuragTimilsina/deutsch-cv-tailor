import React, { useEffect, useRef, useState } from "react";
import { Settings, Terminal } from "lucide-react";
import {
  analyzeJob,
  clearLogs,
  createSideCVText,
  deleteApplication,
  deleteProfilePhoto,
  deleteQAMemory,
  deleteSideCV,
  fetchApplication,
  fetchApplications,
  fetchHealth,
  fetchLogs,
  fetchProfile,
  fetchTemplates,
  importMasterCVFile,
  optimizeATS,
  patchApplication,
  saveMasterCV,
  tailorCV,
  toggleSideCV,
  updateQAMemory,
  uploadProfilePhoto,
  uploadSideCVFile,
} from "./api/client";
import { ActivityLogPanel } from "./components/ActivityLogPanel";
import { HistorySidebar } from "./components/HistorySidebar";
import { JobInputStep } from "./components/JobInputStep";
import {
  MasterProfileStep,
  type ImportProgressState,
} from "./components/MasterProfileStep";
import { PhotoCropModal } from "./components/PhotoCropModal";
import {
  PipelineProgressCard,
  type PipelineTaskState,
} from "./components/PipelineProgressCard";
import { PreviewExportStep } from "./components/PreviewExportStep";
import { QuestionnaireStep } from "./components/QuestionnaireStep";
import { SettingsModal } from "./components/SettingsModal";
import type {
  ActivityLogEntry,
  AnalyzeResponse,
  ApplicationSummary,
  GermanCVOptions,
  HealthStatus,
  LanguageMode,
  LatexTemplateSpec,
  LayoutStyleOptions,
  LLMProviderId,
  MasterCV,
  PastedJobInput,
  QAMemoryEntry,
  QuestionnaireAnswer,
  SessionLLMConfig,
  SideCV,
  SingleLanguage,
  TailorResponse,
} from "./types";

const EMPTY_CV: MasterCV = {
  contact: {
    full_name: "",
    headline: "",
    email: "",
    phone: "",
    location: "",
    linkedin: "",
    github: "",
    website: "",
    date_of_birth: "",
    nationality: "",
    work_permit: "",
  },
  summary: "",
  experience: [],
  education: [],
  projects: [],
  publications: [],
  skills: [],
  languages: [],
  certifications: [],
  hobbies: [],
  additional_notes: "",
};

type Step = 1 | 2 | 3 | 4;

const LLM_SESSION_STORAGE_KEY = "deutsch_cv_tailor_llm_session_v1";
const SETUP_DISMISSED_KEY = "deutsch_cv_tailor_setup_dismissed_v1";

const PROVIDER_SHORT_LABELS: Record<LLMProviderId, string> = {
  gemini: "Gemini",
  openai: "OpenAI",
  anthropic: "Claude",
  ollama: "Ollama",
  openai_compatible: "OpenAI-Compat",
};

const DEFAULT_LLM_SESSION: SessionLLMConfig = {
  provider: "gemini",
  apiKeys: {},
  models: { gemini: "gemini-3.5-flash-lite" },
  baseUrls: {
    ollama: "http://127.0.0.1:11434",
    openai_compatible: "https://openrouter.ai/api/v1",
  },
};

function loadStoredLLMSession(): SessionLLMConfig {
  try {
    const raw = window.sessionStorage.getItem(LLM_SESSION_STORAGE_KEY);
    if (!raw) return DEFAULT_LLM_SESSION;
    const parsed = JSON.parse(raw) as Partial<SessionLLMConfig>;
    if (!parsed || typeof parsed !== "object") return DEFAULT_LLM_SESSION;
    const validProviders: LLMProviderId[] = [
      "gemini",
      "openai",
      "anthropic",
      "ollama",
      "openai_compatible",
    ];
    const provider = validProviders.includes(parsed.provider as LLMProviderId)
      ? (parsed.provider as LLMProviderId)
      : "gemini";
    return {
      provider,
      apiKeys: parsed.apiKeys && typeof parsed.apiKeys === "object" ? parsed.apiKeys : {},
      models: parsed.models && typeof parsed.models === "object" ? parsed.models : {},
      baseUrls:
        parsed.baseUrls && typeof parsed.baseUrls === "object"
          ? { ...DEFAULT_LLM_SESSION.baseUrls, ...parsed.baseUrls }
          : { ...DEFAULT_LLM_SESSION.baseUrls },
    };
  } catch {
    return DEFAULT_LLM_SESSION;
  }
}

function checkProviderReady(
  sess: SessionLLMConfig,
  h: HealthStatus | null
): boolean {
  const pid = sess.provider || "gemini";
  if (pid === "ollama") return true;
  const sessionKey = (sess.apiKeys[pid] || "").trim();
  if (sessionKey) return true;
  const envConfigured = Boolean(
    h?.providers?.[pid]?.configured || (pid === "gemini" && h?.gemini_configured)
  );
  if (envConfigured) return true;
  if (pid === "openai_compatible") {
    const baseUrl = (
      sess.baseUrls.openai_compatible ||
      h?.providers?.openai_compatible?.default_base_url ||
      ""
    ).trim();
    if (/^http:\/\/(127\.0\.0\.1|localhost)/i.test(baseUrl)) {
      return true;
    }
  }
  return false;
}

export default function App() {
  const [step, setStep] = useState<Step>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [setupPrompt, setSetupPrompt] = useState<string | null>(null);
  const [logsOpen, setLogsOpen] = useState(false);
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [session, setSession] = useState<SessionLLMConfig>(() =>
    loadStoredLLMSession()
  );
  const sessionRef = useRef(session);
  sessionRef.current = session;

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        LLM_SESSION_STORAGE_KEY,
        JSON.stringify(session)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [session]);

  const [masterCV, setMasterCV] = useState<MasterCV>(EMPTY_CV);
  const [sideCVs, setSideCVs] = useState<SideCV[]>([]);
  const [qaMemory, setQaMemory] = useState<QAMemoryEntry[]>([]);
  const [applications, setApplications] = useState<ApplicationSummary[]>([]);
  const [templates, setTemplates] = useState<LatexTemplateSpec[]>([]);
  const [hasPhoto, setHasPhoto] = useState(false);
  const [photoVersion, setPhotoVersion] = useState(0);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [layoutOptions, setLayoutOptions] = useState<LayoutStyleOptions>({
    template_id: "ats_classic",
    accent_color: "#183A63",
    include_photo: false,
    photo_shape: "rounded",
  });

  const [job, setJob] = useState<PastedJobInput>({
    description: "",
    role_title: "",
    company: "",
    source_url: "",
  });
  const [languageMode, setLanguageMode] = useState<LanguageMode>("both");
  const [germanOptions, setGermanOptions] = useState<GermanCVOptions>({
    include_photo_placeholder: false,
    include_personal_details: false,
    include_signature_block: true,
    signature_place: "",
    signature_date: "",
  });

  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [answers, setAnswers] = useState<QuestionnaireAnswer[]>([]);
  const [saveToMemory, setSaveToMemory] = useState(true);
  const [tailorResult, setTailorResult] = useState<TailorResponse | null>(null);
  const [optimizationRevision, setOptimizationRevision] = useState(0);

  const [importProgress, setImportProgress] =
    useState<ImportProgressState | null>(null);
  const [pipelineTask, setPipelineTask] = useState<PipelineTaskState | null>(
    null
  );
  const [uploadedSource, setUploadedSource] = useState<{
    filename: string;
    isPdf: boolean;
    objectUrl?: string;
    textContent?: string;
  } | null>(null);
  const importAbortRef = useRef<AbortController | null>(null);
  const taskAbortRef = useRef<AbortController | null>(null);
  const loadAppSeqRef = useRef(0);
  const uploadedUrlRef = useRef<string | null>(null);
  uploadedUrlRef.current = uploadedSource?.objectUrl ?? null;

  useEffect(() => {
    return () => {
      importAbortRef.current?.abort();
      taskAbortRef.current?.abort();
      if (uploadedUrlRef.current) {
        URL.revokeObjectURL(uploadedUrlRef.current);
      }
    };
  }, []);

  const refreshLogs = async () => {
    try {
      setLogs(await fetchLogs(50));
    } catch {
      // ignore if backend unreachable
    }
  };

  const handleClearLogs = async () => {
    try {
      await clearLogs();
      setLogs([]);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    let ignored = false;
    const controller = new AbortController();

    const bootstrap = async () => {
      const [hRes, pRes, aRes, lRes, tRes] = await Promise.allSettled([
        fetchHealth(controller.signal),
        fetchProfile(controller.signal),
        fetchApplications(controller.signal),
        fetchLogs(50, controller.signal),
        fetchTemplates(controller.signal),
      ]);
      if (ignored) return;

      if (hRes.status === "fulfilled") {
        const h = hRes.value;
        setHealth(h);

        // Sync default provider/models from backend .env if user hasn't picked a custom session yet
        const hasStoredSession = Boolean(
          window.sessionStorage.getItem(LLM_SESSION_STORAGE_KEY)
        );
        let mergedSession = sessionRef.current;
        if (!hasStoredSession) {
          const defProvider: LLMProviderId = h.default_provider || "gemini";
          const nextModels: Partial<Record<LLMProviderId, string>> = {
            ...mergedSession.models,
          };
          const nextBaseUrls: Partial<Record<LLMProviderId, string>> = {
            ...mergedSession.baseUrls,
          };
          if (h.providers) {
            (Object.keys(h.providers) as LLMProviderId[]).forEach((pid) => {
              const info = h.providers?.[pid];
              if (info?.default_model && !nextModels[pid]) {
                nextModels[pid] = info.default_model;
              }
              if (info?.default_base_url && !nextBaseUrls[pid]) {
                nextBaseUrls[pid] = info.default_base_url;
              }
            });
          } else if (h.default_model) {
            nextModels.gemini = h.default_model;
          }
          mergedSession = {
            ...mergedSession,
            provider: defProvider,
            models: nextModels,
            baseUrls: nextBaseUrls,
          };
          setSession(mergedSession);
        }

        // Auto-open dismissible AI Setup pop-up on first load if no provider is configured in .env
        const alreadyDismissed =
          window.sessionStorage.getItem(SETUP_DISMISSED_KEY) === "1";
        if (
          !alreadyDismissed &&
          !h.any_provider_configured &&
          !checkProviderReady(mergedSession, h)
        ) {
          setSetupPrompt(
            "No AI API key was found in backend/.env. Paste an API key for Gemini, OpenAI, Claude, or OpenRouter — or pick local Ollama to run offline."
          );
          setSettingsOpen(true);
        }
      }
      if (pRes.status === "fulfilled") {
        const profile = pRes.value;
        setMasterCV(profile.master_cv);
        setSideCVs(profile.side_cvs);
        setQaMemory(profile.qa_memory);
        setHasPhoto(Boolean(profile.has_photo));
        if (profile.has_photo) {
          setPhotoVersion((v) => v + 1);
          setLayoutOptions((prev) => ({ ...prev, include_photo: true }));
        }
      }
      if (aRes.status === "fulfilled") {
        setApplications(aRes.value);
      }
      if (lRes.status === "fulfilled") {
        setLogs(lRes.value);
      }
      if (tRes.status === "fulfilled") {
        setTemplates(tRes.value);
      }

      if (hRes.status === "rejected" && pRes.status === "rejected") {
        const reason = hRes.reason;
        setError(
          reason instanceof Error
            ? reason.message
            : "Could not connect to FastAPI backend on port 8000."
        );
      }
    };

    void bootstrap();
    return () => {
      ignored = true;
      controller.abort();
    };
  }, []);

  /** Refreshes Side CVs, Q&A memory, photo flag, and history without overwriting unsaved Master CV edits. */
  const refreshProfileAndApps = async () => {
    const [profile, apps] = await Promise.all([
      fetchProfile(),
      fetchApplications(),
    ]);
    setSideCVs(profile.side_cvs);
    setQaMemory(profile.qa_memory);
    setHasPhoto(Boolean(profile.has_photo));
    setApplications(apps);
  };

  const wrap = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed");
      setLogsOpen(true);
    } finally {
      setBusy(false);
      void refreshLogs();
    }
  };

  const handleSaveMaster = () =>
    wrap(async () => {
      await saveMasterCV(masterCV);
      setNotice("Master CV saved locally.");
    });

  const handleClearMaster = () =>
    wrap(async () => {
      const prevCV = masterCV;
      await saveMasterCV(EMPTY_CV);
      setMasterCV(EMPTY_CV);
      if (uploadedSource?.objectUrl) {
        URL.revokeObjectURL(uploadedSource.objectUrl);
      }
      setUploadedSource(null);
      if (prevCV) {
        setNotice("Master CV cleared.");
      }
    });

  const handleCancelImport = () => {
    importAbortRef.current?.abort();
    importAbortRef.current = null;
    setImportProgress(null);
    setBusy(false);
    setNotice("CV import cancelled.");
  };

  const activeProviderReady = checkProviderReady(session, health);
  const activeProviderLabel = PROVIDER_SHORT_LABELS[session.provider] || "AI";

  const ensureProviderReady = (actionLabel: string): boolean => {
    if (checkProviderReady(session, health)) {
      return true;
    }
    setSetupPrompt(
      `Enter your ${activeProviderLabel} API key (or switch to local Ollama) to ${actionLabel}.`
    );
    setSettingsOpen(true);
    return false;
  };

  const handleCloseSettings = () => {
    setSettingsOpen(false);
    setSetupPrompt(null);
    try {
      window.sessionStorage.setItem(SETUP_DISMISSED_KEY, "1");
    } catch {
      // ignore
    }
  };

  const handleImportMaster = async (file: File) => {
    if (!ensureProviderReady("import and structure your CV")) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    const controller = new AbortController();
    importAbortRef.current = controller;

    setImportProgress({
      active: true,
      filename: file.name,
      fileSizeBytes: file.size,
      stage: 1,
      elapsedSeconds: 0,
    });

    const startMs = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startMs) / 1000);
      setImportProgress((prev) => {
        if (!prev) return null;
        const stage: 1 | 2 | 3 | 4 =
          elapsed < 2 ? 1 : elapsed < 6 ? 2 : elapsed < 14 ? 3 : 4;
        return { ...prev, elapsedSeconds: elapsed, stage };
      });
    }, 500);

    try {
      const isPdf =
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf");
      if (uploadedSource?.objectUrl) {
        URL.revokeObjectURL(uploadedSource.objectUrl);
      }
      if (isPdf) {
        setUploadedSource({
          filename: file.name,
          isPdf: true,
          objectUrl: URL.createObjectURL(file),
        });
      } else {
        const textContent = await file.text();
        setUploadedSource({
          filename: file.name,
          isPdf: false,
          textContent,
        });
      }

      const parsed = await importMasterCVFile(file, session, controller.signal);
      setMasterCV(parsed);
      setNotice(
        `Extracted Master CV from ${file.name} (${parsed.experience.length} roles, ${parsed.education.length} education, ${parsed.projects.length} projects).`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setNotice("CV import cancelled.");
      } else {
        setError(err instanceof Error ? err.message : "Import failed");
        setLogsOpen(true);
      }
    } finally {
      window.clearInterval(timer);
      importAbortRef.current = null;
      setImportProgress(null);
      setBusy(false);
      void refreshLogs();
    }
  };

  const handleUploadSideCV = (label: string, file: File) =>
    wrap(async () => {
      await uploadSideCVFile(label, file, session);
      await refreshProfileAndApps();
      setNotice(`Added Side CV "${label}".`);
    });

  const handleCreateSideCVText = (label: string, content: string) =>
    wrap(async () => {
      await createSideCVText(label, content);
      await refreshProfileAndApps();
      setNotice(`Added Side CV "${label}".`);
    });

  const handleToggleSideCV = (id: string, active: boolean) =>
    wrap(async () => {
      await toggleSideCV(id, active);
      await refreshProfileAndApps();
    });

  const handleDeleteSideCV = (id: string) =>
    wrap(async () => {
      await deleteSideCV(id);
      await refreshProfileAndApps();
    });

  const handleUpdateQA = (id: string, answer: string) =>
    wrap(async () => {
      await updateQAMemory(id, answer);
      await refreshProfileAndApps();
      setNotice("Updated Q&A memory answer.");
    });

  const handleDeleteQA = (id: string) =>
    wrap(async () => {
      await deleteQAMemory(id);
      await refreshProfileAndApps();
    });

  const handleSavePhoto = async (
    blob: Blob,
    filename: string,
    aspect: "portrait" | "square"
  ) => {
    setError(null);
    setNotice(null);
    await uploadProfilePhoto(blob, filename, aspect);
    setHasPhoto(true);
    setPhotoVersion((v) => v + 1);
    const activeSpec = templates.find((t) => t.id === layoutOptions.template_id);
    if (!activeSpec || activeSpec.supports_photo) {
      setLayoutOptions((prev) => ({
        ...prev,
        include_photo: true,
        photo_shape: aspect === "square" ? "circle" : prev.photo_shape,
      }));
    }
    setNotice(
      "Saved CV photo locally in data/profile_photo.jpg. Photo-capable layouts will include it automatically."
    );
    void refreshLogs();
  };

  const handleDeletePhoto = () =>
    wrap(async () => {
      await deleteProfilePhoto();
      setHasPhoto(false);
      setPhotoVersion((v) => v + 1);
      setLayoutOptions((prev) => ({ ...prev, include_photo: false }));
      setNotice("Removed saved CV photo.");
    });

  const handleLatexSourceUpdated = React.useCallback(
    (lang: SingleLanguage, latexSource: string) => {
      setTailorResult((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          latex_sources: {
            ...prev.latex_sources,
            [lang]: latexSource,
          },
        };
      });
    },
    []
  );

  const handleCancelPipeline = () => {
    taskAbortRef.current?.abort();
    taskAbortRef.current = null;
    setPipelineTask(null);
    setBusy(false);
  };

  const runWithPipeline = async (
    config: {
      title: string;
      subtitle: string;
      stages: [string, string, string, string];
      stageTimings?: [number, number, number];
    },
    fn: (signal: AbortSignal) => Promise<void>
  ) => {
    setBusy(true);
    setError(null);
    setNotice(null);

    const controller = new AbortController();
    taskAbortRef.current = controller;

    setPipelineTask({
      title: config.title,
      subtitle: config.subtitle,
      stages: config.stages,
      stage: 1,
      elapsedSeconds: 0,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });

    const [t2, t3, t4] = config.stageTimings ?? [2, 6, 12];
    const startMs = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startMs) / 1000);
      setPipelineTask((prev) => {
        if (!prev) return null;
        const stage: 1 | 2 | 3 | 4 =
          elapsed < t2 ? 1 : elapsed < t3 ? 2 : elapsed < t4 ? 3 : 4;
        return { ...prev, elapsedSeconds: elapsed, stage };
      });
    }, 500);

    try {
      await fn(controller.signal);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setNotice("Operation cancelled.");
      } else {
        setError(err instanceof Error ? err.message : "Operation failed");
        setLogsOpen(true);
      }
    } finally {
      window.clearInterval(timer);
      taskAbortRef.current = null;
      setPipelineTask(null);
      setBusy(false);
      void refreshLogs();
    }
  };

  const handleAnalyze = () => {
    if (!ensureProviderReady("analyze the job description")) return;
    return runWithPipeline(
      {
        title: "Analyzing Job Description & Skill Gaps",
        subtitle: `Comparing Master CV + ${sideCVs.filter((s) => s.active).length} Side CV(s) against pasted JD`,
        stages: [
          "Parsing job requirements",
          "Checking Master & Side CVs",
          "Computing baseline ATS",
          "Drafting gap questions",
        ],
        stageTimings: [2, 5, 9],
      },
      async (signal) => {
        const res = await analyzeJob(
          { job, master_cv: masterCV, language_mode: languageMode },
          session,
          signal
        );
        setAnalysis(res);
        setAnswers(
          res.questions.map((q) => ({
            question_id: q.id,
            question: q.question,
            answer: "",
            target_requirement: q.target_requirement,
          }))
        );
        await refreshProfileAndApps();
        setStep(3);
      }
    );
  };

  const handleTailor = () => {
    if (!ensureProviderReady("tailor your CV")) return;
    return runWithPipeline(
      {
        title: `Generating Tailored CV (${languageMode.toUpperCase()})`,
        subtitle: `Grounded ${activeProviderLabel} tailoring, LaTeX rendering & final ATS audit`,
        stages: [
          "Merging Q&A & Side CVs",
          `Tailoring CV (${languageMode.toUpperCase()})`,
          "Rendering LaTeX & PDF",
          "Running final ATS audit",
        ],
        stageTimings: [2, 7, 14],
      },
      async (signal) => {
        if (!analysis) return;
        const res = await tailorCV(
          {
            application_id: analysis.application_id,
            job,
            job_requirements: analysis.job_requirements,
            language_mode: languageMode,
            master_cv: masterCV,
            answers,
            save_answers_to_memory: saveToMemory,
            baseline_ats_score: analysis.baseline_ats_score,
            german_options: germanOptions,
            layout_options: layoutOptions,
          },
          session,
          signal
        );
        setTailorResult(res);
        await refreshProfileAndApps();
        setStep(4);
      }
    );
  };

  const handleOptimizeATS = (lang: SingleLanguage, acceptedIds: string[]) => {
    if (!ensureProviderReady("optimize your CV for ATS")) return;
    return runWithPipeline(
      {
        title: `Optimizing ${lang.toUpperCase()} CV for ATS`,
        subtitle: `Applying ${acceptedIds.length} approved suggestion(s) & re-compiling LaTeX`,
        stages: [
          "Applying approved edits",
          "Tightening ATS keywords",
          "Re-compiling LaTeX PDF",
          "Refreshing ATS score",
        ],
        stageTimings: [2, 6, 11],
      },
      async (signal) => {
        if (!analysis || !tailorResult) return;
        const currentCV = tailorResult.tailored_cvs[lang];
        const currentReport = tailorResult.ats_reports[lang];
        if (!currentCV || !currentReport) return;

        const opt = await optimizeATS(
          {
            application_id: tailorResult.application_id,
            job_requirements: analysis.job_requirements,
            master_cv: masterCV,
            tailored_cv: currentCV,
            accepted_suggestion_ids: acceptedIds,
            all_suggestions: currentReport.suggestions,
            baseline_score: analysis.baseline_ats_score,
            german_options: germanOptions,
            layout_options: layoutOptions,
          },
          session,
          signal
        );

        setTailorResult((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            tailored_cvs: {
              ...prev.tailored_cvs,
              [lang]: opt.tailored_cv,
            },
            latex_sources: {
              ...prev.latex_sources,
              [lang]: opt.latex_source,
            },
            ats_reports: {
              ...prev.ats_reports,
              [lang]: opt.ats_report,
            },
          };
        });
        setOptimizationRevision((r) => r + 1);
        setNotice(
          `Optimized ${lang.toUpperCase()} CV — new ATS score: ${opt.ats_report.overall_score}%. Updated LaTeX preview is ready below.`
        );
        await refreshProfileAndApps();
      }
    );
  };

  const handleLoadApplication = (appId: string) =>
    wrap(async () => {
      const seq = ++loadAppSeqRef.current;
      const rec = await fetchApplication(appId);
      if (seq !== loadAppSeqRef.current) return;
      setJob(rec.job);
      setLanguageMode(rec.language_mode);
      if (rec.german_options) {
        setGermanOptions(rec.german_options);
      }
      if (rec.layout_options) {
        setLayoutOptions(rec.layout_options);
      }
      setAnalysis({
        application_id: rec.application_id,
        job_requirements: rec.job_requirements,
        baseline_ats_score: rec.baseline_ats_score ?? 0,
        strengths: [],
        gaps: [],
        questions: rec.questions,
        active_side_cvs_used: [],
      });
      setAnswers(rec.answers);
      if (Object.keys(rec.tailored_cvs).length > 0) {
        setTailorResult({
          application_id: rec.application_id,
          language_mode: rec.language_mode,
          tailored_cvs: rec.tailored_cvs,
          latex_sources: rec.latex_sources,
          ats_reports: rec.ats_reports,
          saved_memory_count: 0,
        });
        setStep(4);
      } else {
        setTailorResult(null);
        setStep(3);
      }
    });

  const handlePinApplication = (appId: string, pinned: boolean) =>
    wrap(async () => {
      await patchApplication(appId, { pinned });
      await refreshProfileAndApps();
    });

  const handleRenameApplication = (appId: string, title: string) =>
    wrap(async () => {
      await patchApplication(appId, { custom_title: title });
      await refreshProfileAndApps();
    });

  const handleDeleteApplication = (appId: string) =>
    wrap(async () => {
      await deleteApplication(appId);
      const activeId =
        tailorResult?.application_id || analysis?.application_id;
      if (activeId === appId) {
        setAnalysis(null);
        setAnswers([]);
        setTailorResult(null);
        setStep(2);
      }
      await refreshProfileAndApps();
      setNotice("Application removed from history.");
    });

  const handleNewApplication = () => {
    taskAbortRef.current?.abort();
    taskAbortRef.current = null;
    setPipelineTask(null);
    setBusy(false);
    setJob({ description: "", role_title: "", company: "", source_url: "" });
    setAnalysis(null);
    setAnswers([]);
    setTailorResult(null);
    setError(null);
    setNotice(null);
    setStep(2);
  };

  return (
    <div className="app-shell">
      <HistorySidebar
        applications={applications}
        activeAppId={tailorResult?.application_id || analysis?.application_id || null}
        onSelectApplication={handleLoadApplication}
        onPinApplication={handlePinApplication}
        onRenameApplication={handleRenameApplication}
        onDeleteApplication={handleDeleteApplication}
        onNewApplication={handleNewApplication}
        onOpenSettings={() => {
          setSetupPrompt(null);
          setSettingsOpen(true);
        }}
        health={health}
        activeProviderLabel={activeProviderLabel}
        activeProviderReady={activeProviderReady}
      />

      <main className="main-area">
        <div className="topbar">
          <div className="stepper">
            <button
              className={`step-pill ${step === 1 ? "active" : ""}`}
              onClick={() => setStep(1)}
            >
              <span className="step-num">1</span>
              Master &amp; Side CVs
            </button>
            <button
              className={`step-pill ${step === 2 ? "active" : ""}`}
              onClick={() => setStep(2)}
            >
              <span className="step-num">2</span>
              Job &amp; Language
            </button>
            <button
              className={`step-pill ${step === 3 ? "active" : ""}`}
              disabled={!analysis}
              onClick={() => analysis && setStep(3)}
            >
              <span className="step-num">3</span>
              Gap Q&amp;A
            </button>
            <button
              className={`step-pill ${step === 4 ? "active" : ""}`}
              disabled={!tailorResult}
              onClick={() => tailorResult && setStep(4)}
            >
              <span className="step-num">4</span>
              CV &amp; ATS
            </button>
          </div>

          <button
            className="btn"
            onClick={() => {
              const next = !logsOpen;
              setLogsOpen(next);
              if (next) void refreshLogs();
            }}
          >
            <Terminal size={15} />
            Diagnostics Log
            {logs.some((l) => l.level === "error") ? (
              <span className="badge missing">
                {logs.filter((l) => l.level === "error").length} err
              </span>
            ) : logs.some((l) => l.level === "warning") ? (
              <span className="badge partial">
                {logs.filter((l) => l.level === "warning").length} warn
              </span>
            ) : null}
          </button>
        </div>

        <ActivityLogPanel
          open={logsOpen}
          logs={logs}
          onRefresh={() => void refreshLogs()}
          onClear={() => void handleClearLogs()}
          onClose={() => setLogsOpen(false)}
        />

        {pipelineTask && (
          <PipelineProgressCard
            task={pipelineTask}
            onCancel={handleCancelPipeline}
          />
        )}

        {error && (
          <div className="alert error" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="alert info" role="status" aria-live="polite">
            {notice}
          </div>
        )}

        {step === 1 && (
          <MasterProfileStep
            masterCV={masterCV}
            sideCVs={sideCVs}
            qaMemory={qaMemory}
            maxSideCVs={health?.max_side_cvs ?? 3}
            busy={busy}
            importProgress={importProgress}
            uploadedSource={uploadedSource}
            onCancelImport={handleCancelImport}
            onUpdateMasterCV={setMasterCV}
            onSaveMasterCV={handleSaveMaster}
            onClearMasterCV={handleClearMaster}
            onImportFile={handleImportMaster}
            onUploadSideCV={handleUploadSideCV}
            onCreateSideCVText={handleCreateSideCVText}
            onToggleSideCV={handleToggleSideCV}
            onDeleteSideCV={handleDeleteSideCV}
            onUpdateQAMemory={handleUpdateQA}
            onDeleteQAMemory={handleDeleteQA}
            hasPhoto={hasPhoto}
            photoVersion={photoVersion}
            onOpenPhotoUpload={() => setPhotoModalOpen(true)}
            onDeletePhoto={handleDeletePhoto}
            onNext={() => setStep(2)}
          />
        )}

        {step === 2 && (
          <JobInputStep
            job={job}
            languageMode={languageMode}
            germanOptions={germanOptions}
            activeSideCVCount={sideCVs.filter((s) => s.active).length}
            busy={busy}
            onChangeJob={setJob}
            onChangeLanguageMode={setLanguageMode}
            onChangeGermanOptions={setGermanOptions}
            onBack={() => setStep(1)}
            onAnalyze={handleAnalyze}
          />
        )}

        {step === 3 && analysis && (
          <QuestionnaireStep
            analysis={analysis}
            answers={answers}
            saveToMemory={saveToMemory}
            busy={busy}
            onChangeAnswer={(qId, value) =>
              setAnswers((prev) =>
                prev.map((a) =>
                  a.question_id === qId ? { ...a, answer: value } : a
                )
              )
            }
            onToggleSaveToMemory={setSaveToMemory}
            onBack={() => setStep(2)}
            onTailor={handleTailor}
          />
        )}

        {step === 4 && tailorResult && (
          <PreviewExportStep
            result={tailorResult}
            germanOptions={germanOptions}
            templates={templates}
            layoutOptions={layoutOptions}
            hasPhoto={hasPhoto}
            photoVersion={photoVersion}
            busy={busy}
            optimizationRevision={optimizationRevision}
            onChangeLayout={setLayoutOptions}
            onOpenPhotoUpload={() => setPhotoModalOpen(true)}
            onDeletePhoto={handleDeletePhoto}
            onLatexSourceUpdated={handleLatexSourceUpdated}
            onBack={() => setStep(3)}
            onOptimize={handleOptimizeATS}
          />
        )}
      </main>

      <PhotoCropModal
        open={photoModalOpen}
        defaultAspect={
          layoutOptions.template_id === "sidebar_modern" ||
          layoutOptions.photo_shape === "circle"
            ? "square"
            : "portrait"
        }
        busy={busy}
        onClose={() => setPhotoModalOpen(false)}
        onSaveCropped={handleSavePhoto}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={handleCloseSettings}
        session={session}
        onChange={setSession}
        health={health}
        setupPrompt={setupPrompt}
      />

      {/* Sticky mobile/tablet bottom status & settings bar (visible <= 980px) */}
      <div className="mobile-status-bar">
        <div className="row" style={{ gap: 10 }}>
          <span className="row" style={{ gap: 5, fontSize: "0.76rem" }}>
            <span
              className={`status-dot ${health?.latex_compiler ? "ok" : "warn"}`}
            />
            {health?.latex_compiler || "No LaTeX"}
          </span>
          <span className="row" style={{ gap: 5, fontSize: "0.76rem" }}>
            <span
              className={`status-dot ${activeProviderReady ? "ok" : "warn"}`}
            />
            {activeProviderReady ? `${activeProviderLabel} OK` : "Set Key"}
          </span>
        </div>
        <button
          className="btn"
          onClick={() => {
            setSetupPrompt(null);
            setSettingsOpen(true);
          }}
        >
          <Settings size={14} />
          AI &amp; Keys
        </button>
      </div>
    </div>
  );
}
