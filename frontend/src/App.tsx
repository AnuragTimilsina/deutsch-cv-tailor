import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Terminal } from "lucide-react";
import {
  analyzeJob,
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
import {
  DEFAULT_GERMAN_OPTIONS,
  DEFAULT_LANGUAGE_MODE,
  DEFAULT_LAYOUT_OPTIONS,
  EMPTY_CV,
  EMPTY_JOB,
  LLM_SESSION_STORAGE_KEY,
  PROVIDER_SHORT_LABELS,
  SETUP_DISMISSED_KEY,
  type Step,
  type UploadedSource,
} from "./constants/appDefaults";
import { useDiagnosticsLogs } from "./hooks/useDiagnosticsLogs";
import { useTimedProgress } from "./hooks/useTimedProgress";
import type {
  AnalyzeResponse,
  ApplicationSummary,
  GermanCVOptions,
  HealthStatus,
  LanguageMode,
  LatexTemplateSpec,
  LayoutStyleOptions,
  MasterCV,
  PastedJobInput,
  QAMemoryEntry,
  QuestionnaireAnswer,
  SessionLLMConfig,
  SideCV,
  SingleLanguage,
  TailorResponse,
} from "./types";
import {
  checkProviderReady,
  loadStoredLLMSession,
  mergeBackendDefaults,
  sessionStore,
} from "./utils/llmSession";

import { SplashScreen } from "./components/SplashScreen";

export default function App() {
  // --- Navigation & global feedback ---
  const [step, setStep] = useState<Step>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // --- Provider health, settings modal & session config ---
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [booting, setBooting] = useState(true);
  const [splashVisible, setSplashVisible] = useState(true);
  const [bootStatus, setBootStatus] = useState("Checking engine & vault...");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [setupPrompt, setSetupPrompt] = useState<string | null>(null);
  const [session, setSession] = useState<SessionLLMConfig>(loadStoredLLMSession);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  // --- Persistent profile assets & history ---
  const [masterCV, setMasterCV] = useState<MasterCV>(EMPTY_CV);
  const [sideCVs, setSideCVs] = useState<SideCV[]>([]);
  const [qaMemory, setQaMemory] = useState<QAMemoryEntry[]>([]);
  const [applications, setApplications] = useState<ApplicationSummary[]>([]);
  const [templates, setTemplates] = useState<LatexTemplateSpec[]>([]);
  const [hasPhoto, setHasPhoto] = useState(false);
  const [photoVersion, setPhotoVersion] = useState(0);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [uploadedSource, setUploadedSource] = useState<UploadedSource | null>(null);

  // --- Active application tailoring state (Steps 2–4) ---
  const [job, setJob] = useState<PastedJobInput>(EMPTY_JOB);
  const [languageMode, setLanguageMode] =
    useState<LanguageMode>(DEFAULT_LANGUAGE_MODE);
  const [germanOptions, setGermanOptions] =
    useState<GermanCVOptions>(DEFAULT_GERMAN_OPTIONS);
  const [layoutOptions, setLayoutOptions] =
    useState<LayoutStyleOptions>(DEFAULT_LAYOUT_OPTIONS);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [answers, setAnswers] = useState<QuestionnaireAnswer[]>([]);
  const [saveToMemory, setSaveToMemory] = useState(true);
  const [tailorResult, setTailorResult] = useState<TailorResponse | null>(null);
  const [optimizationRevision, setOptimizationRevision] = useState(0);

  // --- Progress runners & race-condition guards ---
  const {
    logs,
    setLogs,
    logsOpen,
    setLogsOpen,
    toggleLogs,
    refreshLogs,
    handleClearLogs,
    errorCount,
    warningCount,
  } = useDiagnosticsLogs();
  const importRunner = useTimedProgress<ImportProgressState>();
  const pipelineRunner = useTimedProgress<PipelineTaskState>();
  const loadAppSeqRef = useRef(0);
  const uploadedUrlRef = useRef<string | null>(null);
  uploadedUrlRef.current = uploadedSource?.objectUrl ?? null;

  // Keep LLM session persisted in sessionStorage
  useEffect(() => {
    sessionStore.set(LLM_SESSION_STORAGE_KEY, JSON.stringify(session));
  }, [session]);

  // Revoke any local PDF blob URL on unmount
  useEffect(() => {
    return () => {
      if (uploadedUrlRef.current) URL.revokeObjectURL(uploadedUrlRef.current);
    };
  }, []);

  // Initial bootstrap: load health, profile, history, logs, and templates in parallel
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

        let activeSession = sessionRef.current;
        if (!sessionStore.get(LLM_SESSION_STORAGE_KEY)) {
          activeSession = mergeBackendDefaults(activeSession, h);
          setSession(activeSession);
        }

        const alreadyDismissed = sessionStore.get(SETUP_DISMISSED_KEY) === "1";
        if (
          !alreadyDismissed &&
          !h.any_provider_configured &&
          !checkProviderReady(activeSession, h)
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

      if (aRes.status === "fulfilled") setApplications(aRes.value);
      if (lRes.status === "fulfilled") setLogs(lRes.value);
      if (tRes.status === "fulfilled") setTemplates(tRes.value);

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
  }, [setLogs]);

  // --- Shared action wrappers ---

  /** Refreshes side CVs, Q&A memory, photo state, and history without clobbering draft CV edits. */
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

  /** Executes a standard API action with busy state, error reporting, and log refresh. */
  const runAction = async (fn: () => Promise<void>) => {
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

  /** Executes a multi-stage LLM/LaTeX task with an abortable progress card. */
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
    window.scrollTo({ top: 0, behavior: "smooth" });

    const signal = pipelineRunner.start(
      {
        title: config.title,
        subtitle: config.subtitle,
        stages: config.stages,
      },
      config.stageTimings
    );

    try {
      await fn(signal);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setNotice("Operation cancelled.");
      } else {
        setError(err instanceof Error ? err.message : "Operation failed");
        setLogsOpen(true);
      }
    } finally {
      pipelineRunner.stop();
      setBusy(false);
      void refreshLogs();
    }
  };

  // --- Provider readiness & settings ---
  const activeProviderReady = checkProviderReady(session, health);
  const activeProviderLabel = PROVIDER_SHORT_LABELS[session.provider] || "AI";

  const ensureProviderReady = (actionLabel: string): boolean => {
    if (checkProviderReady(session, health)) return true;
    setSetupPrompt(
      `Enter your ${activeProviderLabel} API key (or switch to local Ollama) to ${actionLabel}.`
    );
    setSettingsOpen(true);
    return false;
  };

  const handleCloseSettings = () => {
    setSettingsOpen(false);
    setSetupPrompt(null);
    sessionStore.set(SETUP_DISMISSED_KEY, "1");
  };

  // --- Step 1: Master CV, side CVs, Q&A memory & photo ---
  const handleSaveMaster = () =>
    runAction(async () => {
      await saveMasterCV(masterCV);
      setNotice("Master CV saved locally.");
    });

  const handleClearMaster = () =>
    runAction(async () => {
      await saveMasterCV(EMPTY_CV);
      setMasterCV(EMPTY_CV);
      if (uploadedSource?.objectUrl) {
        URL.revokeObjectURL(uploadedSource.objectUrl);
      }
      setUploadedSource(null);
      setNotice("Master CV cleared.");
    });

  const handleCancelImport = () => {
    importRunner.cancel();
    setBusy(false);
    setNotice("CV import cancelled.");
  };

  const handleImportMaster = async (file: File) => {
    if (!ensureProviderReady("import and structure your CV")) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    const signal = importRunner.start(
      { active: true, filename: file.name, fileSizeBytes: file.size },
      [2, 6, 14]
    );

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
        setUploadedSource({
          filename: file.name,
          isPdf: false,
          textContent: await file.text(),
        });
      }

      const parsed = await importMasterCVFile(file, session, signal);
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
      importRunner.stop();
      setBusy(false);
      void refreshLogs();
    }
  };

  const handleUploadSideCV = (label: string, file: File) =>
    runAction(async () => {
      await uploadSideCVFile(label, file, session);
      await refreshProfileAndApps();
      setNotice(`Added Side CV "${label}".`);
    });

  const handleCreateSideCVText = (label: string, content: string) =>
    runAction(async () => {
      await createSideCVText(label, content);
      await refreshProfileAndApps();
      setNotice(`Added Side CV "${label}".`);
    });

  const handleToggleSideCV = (id: string, active: boolean) =>
    runAction(async () => {
      await toggleSideCV(id, active);
      await refreshProfileAndApps();
    });

  const handleDeleteSideCV = (id: string) =>
    runAction(async () => {
      await deleteSideCV(id);
      await refreshProfileAndApps();
    });

  const handleUpdateQA = (id: string, answer: string) =>
    runAction(async () => {
      await updateQAMemory(id, answer);
      await refreshProfileAndApps();
      setNotice("Updated Q&A memory answer.");
    });

  const handleDeleteQA = (id: string) =>
    runAction(async () => {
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
    runAction(async () => {
      await deleteProfilePhoto();
      setHasPhoto(false);
      setPhotoVersion((v) => v + 1);
      setLayoutOptions((prev) => ({ ...prev, include_photo: false }));
      setNotice("Removed saved CV photo.");
    });

  // --- Steps 2–4: Analyze, tailor & ATS optimization ---
  const activeSideCVCount = useMemo(
    () => sideCVs.filter((s) => s.active).length,
    [sideCVs]
  );

  const handleAnalyze = () => {
    if (!ensureProviderReady("analyze the job description")) return;
    return runWithPipeline(
      {
        title: "Analyzing Job Description & Skill Gaps",
        subtitle: `Comparing Master CV + ${activeSideCVCount} Side CV(s) against pasted JD`,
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

        setTailorResult((prev) =>
          prev
            ? {
              ...prev,
              tailored_cvs: { ...prev.tailored_cvs, [lang]: opt.tailored_cv },
              latex_sources: { ...prev.latex_sources, [lang]: opt.latex_source },
              ats_reports: { ...prev.ats_reports, [lang]: opt.ats_report },
            }
            : null
        );
        setOptimizationRevision((r) => r + 1);
        setNotice(
          `Optimized ${lang.toUpperCase()} CV — new ATS score: ${opt.ats_report.overall_score}%. Updated LaTeX preview is ready below.`
        );
        await refreshProfileAndApps();
      }
    );
  };

  const handleLatexSourceUpdated = useCallback(
    (lang: SingleLanguage, latexSource: string) => {
      setTailorResult((prev) =>
        prev
          ? {
            ...prev,
            latex_sources: { ...prev.latex_sources, [lang]: latexSource },
          }
          : null
      );
    },
    []
  );

  // --- History sidebar actions ---
  const handleLoadApplication = (appId: string) =>
    runAction(async () => {
      const seq = ++loadAppSeqRef.current;
      const rec = await fetchApplication(appId);
      if (seq !== loadAppSeqRef.current) return; // Ignore stale responses

      setJob(rec.job);
      setLanguageMode(rec.language_mode);
      if (rec.german_options) setGermanOptions(rec.german_options);
      if (rec.layout_options) setLayoutOptions(rec.layout_options);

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
    runAction(async () => {
      await patchApplication(appId, { pinned });
      await refreshProfileAndApps();
    });

  const handleRenameApplication = (appId: string, title: string) =>
    runAction(async () => {
      await patchApplication(appId, { custom_title: title });
      await refreshProfileAndApps();
    });

  const handleDeleteApplication = (appId: string) =>
    runAction(async () => {
      await deleteApplication(appId);
      const activeId = tailorResult?.application_id || analysis?.application_id;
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
    pipelineRunner.cancel();
    setBusy(false);
    setJob(EMPTY_JOB);
    setAnalysis(null);
    setAnswers([]);
    setTailorResult(null);
    setError(null);
    setNotice(null);
    setStep(2);
  };

  // --- Derived view values ---
  const activeAppId =
    tailorResult?.application_id || analysis?.application_id || null;

  const steps: Array<{ id: Step; label: string; disabled?: boolean }> = [
    { id: 1, label: "CV Vault & Extras" },
    { id: 2, label: "Role & Language" },
    { id: 3, label: "Gap Check", disabled: !analysis },
    { id: 4, label: "Preview & ATS", disabled: !tailorResult || !analysis },
  ];

  return (
    <div className="app-shell">
      {splashVisible && (
        <SplashScreen
          loading={booting}
          statusText={bootStatus}
          providerLabel={activeProviderLabel}
          compilerName={health?.latex_compiler}
          onDone={() => setSplashVisible(false)}
        />
      )}
      <HistorySidebar
        applications={applications}
        activeAppId={activeAppId}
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
        <header className="studio-topbar" aria-label="Workflow steps">
          <nav className="studio-stepper" aria-label="Steps">
            {steps.map(({ id, label, disabled }) => {
              const isActive = step === id;
              const isDone = !disabled && step > id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={isActive ? "step" : undefined}
                  className={`studio-step ${isActive ? "is-active" : ""} ${isDone ? "is-done" : ""
                    }`}
                  disabled={disabled}
                  onClick={() => !disabled && setStep(id)}
                >
                  <span className="studio-step-num">{isDone ? "✓" : id}</span>
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            className={`studio-diag-btn ${logsOpen ? "is-open" : ""}`}
            onClick={toggleLogs}
          >
            <Terminal size={15} />
            <span>Diagnostics</span>
            {errorCount > 0 ? (
              <span className="studio-pill err">{errorCount}</span>
            ) : warningCount > 0 ? (
              <span className="studio-pill warn">{warningCount}</span>
            ) : null}
          </button>
        </header>

        <ActivityLogPanel
          open={logsOpen}
          logs={logs}
          onRefresh={() => void refreshLogs()}
          onClear={() => void handleClearLogs()}
          onClose={() => setLogsOpen(false)}
        />

        {pipelineRunner.state && (
          <PipelineProgressCard
            task={pipelineRunner.state}
            onCancel={() => {
              pipelineRunner.cancel();
              setBusy(false);
            }}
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
            importProgress={importRunner.state}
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
            activeSideCVCount={activeSideCVCount}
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

        {step === 4 && tailorResult && analysis && (
          <PreviewExportStep
            result={tailorResult}
            templates={templates}
            layoutOptions={layoutOptions}
            germanOptions={germanOptions}
            hasPhoto={hasPhoto}
            photoVersion={photoVersion}
            busy={busy}
            optimizationRevision={optimizationRevision}
            onChangeLayout={setLayoutOptions}
            onOpenPhotoUpload={() => setPhotoModalOpen(true)}
            onDeletePhoto={handleDeletePhoto}
            onOptimize={handleOptimizeATS}
            onLatexSourceUpdated={handleLatexSourceUpdated}
            onBack={() => setStep(3)}
          />
        )}
      </main>

      <SettingsModal
        open={settingsOpen}
        setupPrompt={setupPrompt}
        session={session}
        health={health}
        onChange={(next) => setSession(next)}
        onClose={handleCloseSettings}
      />

      <PhotoCropModal
        open={photoModalOpen}
        onSaveCropped={handleSavePhoto}
        onClose={() => setPhotoModalOpen(false)}
      />
    </div>
  );
}