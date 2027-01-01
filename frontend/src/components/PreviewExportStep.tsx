import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  CornerDownRight,
  Download,
  Eye,
  FileArchive,
  Loader2,
  Pencil,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import {
  compileLatexBlob,
  exportCVBlob,
  LatexCompileError,
  renderTemplatePreview,
  type LatexCompileErrorInfo,
} from "../api/client";
import type {
  ATSScoreReport,
  GermanCVOptions,
  LatexTemplateSpec,
  LayoutStyleOptions,
  SingleLanguage,
  TailorResponse,
} from "../types";
import { ATSScorePanel } from "./ATSScorePanel";
import {
  LatexCodeEditor,
  type LatexCodeEditorHandle,
} from "./LatexCodeEditor";
import { LayoutToolbar } from "./LayoutToolbar";

interface Props {
  result: TailorResponse;
  germanOptions: GermanCVOptions;
  templates: LatexTemplateSpec[];
  layoutOptions: LayoutStyleOptions;
  hasPhoto: boolean;
  photoVersion: number;
  busy: boolean;
  optimizationRevision: number;
  onChangeLayout: (next: LayoutStyleOptions) => void;
  onOpenPhotoUpload: () => void;
  onDeletePhoto: () => void;
  onLatexSourceUpdated: (lang: SingleLanguage, latexSource: string) => void;
  onBack: () => void;
  onOptimize: (lang: SingleLanguage, acceptedIds: string[]) => void;
}

const DEFAULT_RENDER_SIG = JSON.stringify({
  template_id: "ats_classic",
  accent_color: "#183A63",
  include_photo: false,
  photo_shape: "rounded",
  hasPhoto: false,
  photoVersion: 0,
});

const PREVIEW_EXPORT_CSS = `
  @keyframes pe-spin {
    to { transform: rotate(360deg); }
  }

  .pe-spin {
    animation: pe-spin 1s linear infinite;
  }

  .pe-shell {
    border: 1px solid var(--border-strong);
    border-radius: var(--radius);
    background-color: var(--surface);
    box-shadow: var(--shadow);
    overflow: hidden;
    margin-bottom: 16px;
  }

  .pe-hero {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 14px;
    flex-wrap: wrap;
    padding: 18px 22px;
    background:
      radial-gradient(circle at 92% 15%, rgba(37, 99, 235, 0.25), transparent 46%),
      var(--sidebar-bg);
    color: var(--sidebar-text);
    border-bottom: 1px solid var(--sidebar-border);
  }

  .pe-hero h2 {
    margin: 0 0 5px;
    color: #ffffff;
    font-size: 1.24rem;
  }

  .pe-hero code {
    background: rgba(255, 255, 255, 0.1);
    color: #dbeafe;
    padding: 1px 6px;
    border-radius: 5px;
  }

  .pe-body {
    padding: 18px 20px;
  }

  .pe-changelog {
    padding: 13px 16px;
    border-radius: var(--radius-sm);
    background-color: var(--surface-tint);
    border: 1px solid #bfdbfe;
    border-left: 3px solid var(--royal);
    margin-bottom: 16px;
  }

  .pe-viewbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    background-color: var(--surface-alt);
    border: 1px solid var(--border);
    margin-bottom: 14px;
  }

  .pe-pane {
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    overflow: hidden;
    background-color: var(--surface);
  }

  .pe-pane-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    padding: 9px 13px;
    background-color: var(--sidebar-bg);
    color: var(--sidebar-text);
    border-bottom: 1px solid var(--sidebar-border);
    font-size: 0.82rem;
    font-weight: 600;
  }

  .pe-error-pane {
    height: clamp(360px, 60vh, 580px);
    display: flex;
    flex-direction: column;
    background-color: #160d10;
    color: #fecdd3;
  }

  .pe-error-banner {
    padding: 14px 16px;
    border-bottom: 1px solid rgba(244, 63, 94, 0.35);
    background-color: rgba(220, 38, 38, 0.16);
  }

  .pe-error-log {
    flex: 1;
    margin: 0;
    padding: 14px 16px;
    overflow: auto;
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.76rem;
    line-height: 1.55;
    color: #fca5a5;
    white-space: pre-wrap;
    word-break: break-word;
  }

  @media (prefers-reduced-motion: reduce) {
    .pe-spin {
      animation: none !important;
    }
  }
`;

export const PreviewExportStep: React.FC<Props> = ({
  result,
  germanOptions,
  templates,
  layoutOptions,
  hasPhoto,
  photoVersion,
  busy,
  optimizationRevision,
  onChangeLayout,
  onOpenPhotoUpload,
  onDeletePhoto,
  onLatexSourceUpdated,
  onBack,
  onOptimize,
}) => {
  const availableLangs = useMemo(
    () =>
      (Object.keys(result.tailored_cvs) as SingleLanguage[]).filter(
        (l): l is SingleLanguage => l === "de" || l === "en"
      ),
    [result.tailored_cvs]
  );
  const [activeLang, setActiveLang] = useState<SingleLanguage>(
    availableLangs[0] || "de"
  );
  const [viewMode, setViewMode] = useState<"pdf" | "latex">("pdf");
  const [isEditingLatex, setIsEditingLatex] = useState(false);
  const [editedLatex, setEditedLatex] = useState<Record<string, string>>({});
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfDirty, setPdfDirty] = useState(false);
  const [compileError, setCompileError] =
    useState<LatexCompileErrorInfo | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [renderingLayout, setRenderingLayout] = useState(false);
  const [editorResetNonce, setEditorResetNonce] = useState(0);
  const [compilePhase, setCompilePhase] = useState<
    "rendering" | "compiling" | "finishing" | null
  >(null);
  const [compileStartedAt, setCompileStartedAt] = useState<number | null>(null);
  const [compileElapsedMs, setCompileElapsedMs] = useState(0);
  const [lastCompileMeta, setLastCompileMeta] = useState<{
    cached: boolean;
    durationMs: number;
    engine: string;
  } | null>(null);

  const previewCardRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<LatexCodeEditorHandle | null>(null);
  const compileAbortRef = useRef<AbortController | null>(null);
  const pdfUrlRef = useRef<string | null>(null);
  const renderedSigByLangRef = useRef<Record<string, string>>({});
  const prevPhotoVersionRef = useRef<number>(photoVersion);
  const editedLatexRef = useRef<Record<string, string>>(editedLatex);
  editedLatexRef.current = editedLatex;

  const replacePdfUrl = useCallback((nextUrl: string | null) => {
    const prev = pdfUrlRef.current;
    if (prev && prev !== nextUrl) {
      URL.revokeObjectURL(prev);
    }
    pdfUrlRef.current = nextUrl;
    setPdfUrl(nextUrl);
  }, []);

  useEffect(() => {
    if (!availableLangs.includes(activeLang) && availableLangs.length > 0) {
      setActiveLang(availableLangs[0]);
    }
  }, [availableLangs, activeLang]);

  useEffect(() => {
    return () => {
      compileAbortRef.current?.abort();
      if (pdfUrlRef.current) {
        URL.revokeObjectURL(pdfUrlRef.current);
        pdfUrlRef.current = null;
      }
    };
  }, []);

  // Live elapsed timer for the inline compile progress bar
  useEffect(() => {
    if (!compileStartedAt) {
      setCompileElapsedMs(0);
      return;
    }
    setCompileElapsedMs(Date.now() - compileStartedAt);
    const id = window.setInterval(() => {
      setCompileElapsedMs(Date.now() - compileStartedAt);
    }, 100);
    return () => window.clearInterval(id);
  }, [compileStartedAt]);

  // Sync fresh LaTeX sources after ATS optimization or new tailoring run, and default to Full PDF Preview
  useEffect(() => {
    const hasUnsavedManualEdits = Object.keys(editedLatexRef.current).length > 0;
    if (optimizationRevision > 0 && hasUnsavedManualEdits) {
      const keepReplace = window.confirm(
        "ATS optimization produced an updated CV. Replace your manual LaTeX edits with the optimized CV?"
      );
      if (!keepReplace) {
        return;
      }
    }
    setEditedLatex({});
    setPdfDirty(false);
    setCompileError(null);
    setLastCompileMeta(null);
    setViewMode("pdf");
    setIsEditingLatex(false);
    setEditorResetNonce((n) => n + 1);
    renderedSigByLangRef.current = {
      de: DEFAULT_RENDER_SIG,
      en: DEFAULT_RENDER_SIG,
    };
    replacePdfUrl(null);
    if (optimizationRevision > 0) {
      previewCardRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [optimizationRevision, replacePdfUrl, result.application_id]);

  const currentCV = result.tailored_cvs[activeLang];
  const baseTex = result.latex_sources[activeLang] || "";
  const currentTex = editedLatex[activeLang] ?? baseTex;
  const isModified =
    editedLatex[activeLang] !== undefined &&
    editedLatex[activeLang] !== baseTex;
  const currentATS: ATSScoreReport | undefined = result.ats_reports[activeLang];

  const desiredSig = JSON.stringify({
    template_id: layoutOptions.template_id,
    accent_color: layoutOptions.accent_color,
    include_photo: layoutOptions.include_photo,
    photo_shape: layoutOptions.photo_shape,
    hasPhoto,
    photoVersion: layoutOptions.include_photo && hasPhoto ? photoVersion : 0,
  });

  const compileManual = useCallback(
    async (
      texToCompile: string,
      lang: SingleLanguage,
      effectiveLayout?: LayoutStyleOptions
    ) => {
      compileAbortRef.current?.abort();
      const controller = new AbortController();
      compileAbortRef.current = controller;

      setExporting(true);
      setCompileError(null);
      setExportError(null);
      setCompilePhase("compiling");
      setCompileStartedAt((prev) => prev ?? Date.now());
      try {
        const res = await compileLatexBlob(
          {
            application_id: result.application_id,
            language: lang,
            latex_source: texToCompile,
            layout_options: effectiveLayout ?? layoutOptions,
          },
          controller.signal
        );
        setCompilePhase("finishing");
        replacePdfUrl(URL.createObjectURL(res.blob));
        setLastCompileMeta({
          cached: res.cached,
          durationMs: res.durationMs,
          engine: res.engine,
        });
        setPdfDirty(false);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        replacePdfUrl(null);
        setLastCompileMeta(null);
        if (err instanceof LatexCompileError) {
          setCompileError(err.info);
        } else {
          setCompileError({
            message:
              err instanceof Error ? err.message : "PDF compilation failed",
            compiler: "unknown",
            errorLine: null,
            fullLog: err instanceof Error ? err.message : "",
          });
        }
      } finally {
        if (compileAbortRef.current === controller) {
          setExporting(false);
          setCompilePhase(null);
          setCompileStartedAt(null);
        }
      }
    },
    [layoutOptions, replacePdfUrl, result.application_id]
  );

  const handleCancelCompile = () => {
    compileAbortRef.current?.abort();
    compileAbortRef.current = null;
    setExporting(false);
    setRenderingLayout(false);
    setCompilePhase(null);
    setCompileStartedAt(null);
  };

  // Smart handling when user uploads/deletes a photo while holding unsaved manual LaTeX edits
  useEffect(() => {
    if (prevPhotoVersionRef.current === photoVersion) return;
    prevPhotoVersionRef.current = photoVersion;
    if (!isModified) return;

    if (hasPhoto && currentTex.includes("profile_photo.jpg")) {
      void compileManual(currentTex, activeLang, layoutOptions);
      return;
    }

    const ok = window.confirm(
      hasPhoto
        ? "Applying your newly uploaded photo to the CV template will replace your manual LaTeX edits for this language. Continue?"
        : "Removing the photo from the CV template will replace your manual LaTeX edits for this language. Continue?"
    );
    if (ok) {
      setEditedLatex((prev) => {
        const copy = { ...prev };
        delete copy[activeLang];
        return copy;
      });
      setEditorResetNonce((n) => n + 1);
    }
  }, [
    activeLang,
    compileManual,
    currentTex,
    hasPhoto,
    isModified,
    layoutOptions,
    photoVersion,
  ]);

  // Re-render LaTeX + recompile PDF whenever template, accent color, or photo state changes
  useEffect(() => {
    if (!currentCV || isModified) return;
    if (renderedSigByLangRef.current[activeLang] === desiredSig) return;

    let cancelled = false;
    const renderController = new AbortController();
    const run = async () => {
      setRenderingLayout(true);
      setCompilePhase("rendering");
      setCompileStartedAt(Date.now());
      setExportError(null);
      setCompileError(null);
      try {
        const rendered = await renderTemplatePreview(
          {
            application_id: result.application_id,
            tailored_cv: currentCV,
            german_options: germanOptions,
            layout_options: layoutOptions,
          },
          renderController.signal
        );
        if (cancelled) return;
        renderedSigByLangRef.current[activeLang] = desiredSig;
        onLatexSourceUpdated(activeLang, rendered.latex_source);
        setEditorResetNonce((n) => n + 1);
        await compileManual(rendered.latex_source, activeLang, layoutOptions);
      } catch (err) {
        if (
          cancelled ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }
        setExportError(
          err instanceof Error
            ? err.message
            : "Failed to render selected template"
        );
        setCompilePhase(null);
        setCompileStartedAt(null);
      } finally {
        setRenderingLayout(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
      renderController.abort();
    };
  }, [
    activeLang,
    compileManual,
    currentCV,
    desiredSig,
    germanOptions,
    isModified,
    layoutOptions,
    onLatexSourceUpdated,
    optimizationRevision,
    result.application_id,
  ]);

  // Automatically load the compiled PDF when landing on Full PDF Preview
  useEffect(() => {
    if (
      viewMode === "pdf" &&
      !isEditingLatex &&
      !renderingLayout &&
      !pdfUrl &&
      !compileError &&
      !exporting &&
      currentTex.trim() &&
      renderedSigByLangRef.current[activeLang] === desiredSig
    ) {
      void compileManual(currentTex, activeLang, layoutOptions);
    }
  }, [
    viewMode,
    isEditingLatex,
    renderingLayout,
    pdfUrl,
    compileError,
    exporting,
    currentTex,
    activeLang,
    desiredSig,
    layoutOptions,
    optimizationRevision,
    compileManual,
  ]);

  const handleLayoutChange = (next: LayoutStyleOptions) => {
    if (isModified) {
      const ok = window.confirm(
        "Switching the Overleaf template, accent color, or photo settings will replace your manual LaTeX edits for this language. Continue?"
      );
      if (!ok) return;
      setEditedLatex((prev) => {
        const copy = { ...prev };
        delete copy[activeLang];
        return copy;
      });
      setEditorResetNonce((n) => n + 1);
    }
    onChangeLayout(next);
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownload = async (format: "pdf" | "tex" | "zip") => {
    setDownloading(true);
    setExportError(null);
    try {
      const overrides: Partial<Record<SingleLanguage, string>> = {};
      for (const lang of availableLangs) {
        if (editedLatex[lang] !== undefined) {
          overrides[lang] = editedLatex[lang];
        }
      }
      const blob = await exportCVBlob({
        application_id: result.application_id,
        tailored_cvs: result.tailored_cvs,
        latex_overrides: overrides,
        german_options: germanOptions,
        layout_options: layoutOptions,
        format,
        language: format === "zip" ? undefined : activeLang,
      });
      const filename =
        format === "zip"
          ? `deutsch_cv_${layoutOptions.template_id}_overleaf.zip`
          : `cv_${activeLang}_${layoutOptions.template_id}.${format}`;
      triggerDownload(blob, filename);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setDownloading(false);
    }
  };

  const handleOpenPdfOnly = async () => {
    setViewMode("pdf");
    setIsEditingLatex(false);
    if (!pdfUrl || pdfDirty || compileError) {
      await compileManual(currentTex, activeLang, layoutOptions);
    }
  };

  const handleResetTex = () => {
    setEditedLatex((prev) => {
      const next = { ...prev };
      delete next[activeLang];
      return next;
    });
    setEditorResetNonce((n) => n + 1);
    setPdfDirty(true);
    setCompileError(null);
  };

  const renderCompileProgressPane = () => {
    const activeStage =
      compilePhase === "rendering" ? 1 : compilePhase === "finishing" ? 3 : 2;
    const elapsedSec = (compileElapsedMs / 1000).toFixed(1);
    const pct =
      compilePhase === "rendering"
        ? 24
        : compilePhase === "finishing"
          ? 95
          : Math.min(
            88,
            Math.round(32 + (1 - Math.exp(-compileElapsedMs / 2500)) * 56)
          );
    const activeTemplateName =
      templates.find((t) => t.id === layoutOptions.template_id)?.short_name ||
      layoutOptions.template_id;
    const stages = [
      { id: 1, label: "Template & photo" },
      { id: 2, label: "LaTeX engine" },
      { id: 3, label: "Render PDF" },
    ];

    return (
      <div className="compile-progress-pane">
        <div className="compile-progress-card">
          <div className="row-between" style={{ marginBottom: 4 }}>
            <div className="row" style={{ gap: 8 }}>
              <Loader2 size={17} className="pe-spin" color="var(--royal)" />
              <strong style={{ fontSize: "0.94rem" }}>
                {compilePhase === "rendering"
                  ? `Applying ${activeTemplateName}...`
                  : "Compiling LaTeX to PDF..."}
              </strong>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <span className="mono-tag">{elapsedSec}s</span>
              <button
                type="button"
                className="btn danger"
                style={{ padding: "4px 8px", fontSize: "0.75rem" }}
                onClick={handleCancelCompile}
              >
                <X size={13} />
                Cancel
              </button>
            </div>
          </div>

          <div
            className="muted"
            style={{ textAlign: "left", fontSize: "0.78rem", marginBottom: 6 }}
          >
            {layoutOptions.include_photo && hasPhoto
              ? `Embedding Pillow-framed ${layoutOptions.photo_shape} photo (zero TikZ overhead)`
              : `Compiling ${activeTemplateName} (${activeLang.toUpperCase()})`}
          </div>

          <div
            className="pipeline-bar-track"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            style={{ margin: "10px 0 12px" }}
          >
            <div className="pipeline-bar-fill" style={{ width: `${pct}%` }} />
          </div>

          <div className="compile-stages">
            {stages.map((st) => {
              const done = st.id < activeStage;
              const active = st.id === activeStage;
              return (
                <div
                  key={st.id}
                  className={`pipeline-step ${done ? "done" : active ? "active" : ""
                    }`}
                >
                  {done ? (
                    <CheckCircle2 size={13} />
                  ) : active ? (
                    <Loader2 size={13} className="pe-spin" />
                  ) : (
                    <span className="mono-tag" style={{ padding: "0 5px" }}>
                      {st.id}
                    </span>
                  )}
                  <span>{st.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const isCompilingView = compilePhase !== null;

  const compileBadgeText = lastCompileMeta
    ? lastCompileMeta.cached
      ? `Synced · ${lastCompileMeta.engine} cache`
      : `Synced · ${(lastCompileMeta.durationMs / 1000).toFixed(1)}s`
    : "Synced";

  const renderCompileErrorPane = (err: LatexCompileErrorInfo) => (
    <div className="pe-error-pane">
      <div className="pe-error-banner">
        <div className="row-between" style={{ marginBottom: 6 }}>
          <div className="row" style={{ color: "#fda4af", fontWeight: 700 }}>
            <AlertTriangle size={16} />
            <span>LaTeX Compilation Failed ({err.compiler})</span>
          </div>
          {err.errorLine && isEditingLatex && (
            <button
              type="button"
              className="btn"
              style={{
                padding: "4px 10px",
                fontSize: "0.78rem",
                background: "rgba(255,255,255,0.1)",
                borderColor: "rgba(253,164,175,0.4)",
                color: "#fff",
              }}
              onClick={() => editorRef.current?.jumpToLine(err.errorLine!)}
            >
              <CornerDownRight size={13} />
              Jump to Line {err.errorLine}
            </button>
          )}
        </div>
        <div
          style={{
            fontSize: "0.86rem",
            color: "#fff1f2",
            fontFamily: '"JetBrains Mono", monospace',
          }}
        >
          {err.message}
        </div>
      </div>

      <pre className="pe-error-log">{err.fullLog || err.message}</pre>
    </div>
  );

  return (
    <div>
      <style>{PREVIEW_EXPORT_CSS}</style>

      <section className="pe-shell" ref={previewCardRef}>
        <div className="pe-hero">
          <div>
            <h2>4. Studio Preview, LaTeX Workbench &amp; ATS</h2>
            <div
              className="row"
              style={{ gap: 8, flexWrap: "wrap", fontSize: "0.8rem" }}
            >
              <span style={{ color: "var(--sidebar-muted)" }}>
                Run ID: <code>{result.application_id}</code>
              </span>
              {result.saved_memory_count > 0 && (
                <span className="mono-tag">
                  +{result.saved_memory_count} Q&amp;A memory
                </span>
              )}
              {isModified && (
                <span className="badge partial">Manual .tex edits</span>
              )}
            </div>
          </div>

          <div className="row" style={{ flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn primary"
              disabled={downloading || exporting || renderingLayout}
              onClick={() => handleDownload("pdf")}
            >
              <Download size={15} />
              {downloading
                ? "Exporting..."
                : `Download ${activeLang.toUpperCase()} PDF`}
            </button>
            <button
              type="button"
              className="btn"
              style={{
                background: "var(--sidebar-surface)",
                color: "#fff",
                borderColor: "var(--sidebar-border)",
              }}
              disabled={downloading || exporting || renderingLayout}
              onClick={() => handleDownload("tex")}
            >
              .tex
            </button>
            {(availableLangs.length > 1 ||
              (layoutOptions.include_photo && hasPhoto)) && (
                <button
                  type="button"
                  className="btn"
                  style={{
                    background: "var(--sidebar-surface)",
                    color: "#fff",
                    borderColor: "var(--sidebar-border)",
                  }}
                  disabled={downloading || exporting || renderingLayout}
                  title="Includes .tex, compiled .pdf, and profile_photo.jpg for 1-click Overleaf upload"
                  onClick={() => handleDownload("zip")}
                >
                  <FileArchive size={14} />
                  {layoutOptions.include_photo && hasPhoto
                    ? "Overleaf .zip"
                    : "DE + EN .zip"}
                </button>
              )}
          </div>
        </div>

        <div className="pe-body">
          {/* Language Tabs */}
          <div className="tab-bar">
            {availableLangs.map((lang) => (
              <button
                key={lang}
                type="button"
                className={`step-pill ${activeLang === lang ? "active" : ""}`}
                aria-pressed={activeLang === lang}
                onClick={() => {
                  compileAbortRef.current?.abort();
                  setExporting(false);
                  setCompilePhase(null);
                  setCompileStartedAt(null);
                  setLastCompileMeta(null);
                  setActiveLang(lang);
                  setPdfDirty(true);
                  setCompileError(null);
                  replacePdfUrl(null);
                }}
              >
                {lang === "de" ? "Deutsch (Lebenslauf)" : "English (CV)"}
                {result.ats_reports[lang] &&
                  ` · ATS ${result.ats_reports[lang].overall_score}%`}
              </button>
            ))}
          </div>

          {/* Changelog & Side CV Attribution */}
          {currentCV && (
            <div className="pe-changelog">
              <div className="row-between" style={{ marginBottom: 6 }}>
                <span
                  className="row"
                  style={{
                    gap: 6,
                    fontSize: "0.86rem",
                    fontWeight: 700,
                    color: "var(--royal-deep)",
                  }}
                >
                  <Sparkles size={14} />
                  Grounded Tailoring Log
                </span>
                {currentCV.side_cv_sources_used.length > 0 && (
                  <span className="badge matched">
                    Side CVs: {currentCV.side_cv_sources_used.join(", ")}
                  </span>
                )}
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.85rem" }}>
                {currentCV.changelog.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Overleaf Template Selector, Accent Swatches & Photo Studio */}
          {templates.length > 0 && (
            <LayoutToolbar
              templates={templates}
              layoutOptions={layoutOptions}
              hasPhoto={hasPhoto}
              photoVersion={photoVersion}
              busy={busy || exporting || renderingLayout}
              onChangeLayout={handleLayoutChange}
              onOpenPhotoUpload={onOpenPhotoUpload}
              onDeletePhoto={onDeletePhoto}
            />
          )}

          {/* View Switcher Bar */}
          <div className="pe-viewbar">
            <div className="row">
              <button
                type="button"
                className={`btn ${viewMode === "pdf" ? "primary" : ""}`}
                disabled={exporting || renderingLayout}
                onClick={handleOpenPdfOnly}
              >
                <Eye size={15} />
                {renderingLayout
                  ? "Applying Template..."
                  : exporting && viewMode === "pdf"
                    ? "Compiling PDF..."
                    : "Full PDF Preview"}
              </button>
              <button
                type="button"
                className={`btn ${viewMode === "latex" ? "primary" : ""}`}
                onClick={() => setViewMode("latex")}
              >
                <Code2 size={15} />
                LaTeX Source (.tex)
              </button>
            </div>
            {viewMode === "pdf" &&
              !isCompilingView &&
              !compileError &&
              pdfUrl && <span className="badge matched">{compileBadgeText}</span>}
          </div>

          {exportError && <div className="alert error">{exportError}</div>}

          {/* LaTeX Source / Split Workbench */}
          {viewMode === "latex" ? (
            isEditingLatex ? (
              <div className="workbench-split" style={{ marginBottom: 0 }}>
                <div className="pe-pane">
                  <div className="pe-pane-head">
                    <span>Editing cv_{activeLang}.tex</span>
                    <div className="row" style={{ gap: 6 }}>
                      {isModified && (
                        <button
                          type="button"
                          className="btn danger"
                          style={{ padding: "4px 9px", fontSize: "0.78rem" }}
                          onClick={handleResetTex}
                        >
                          <RotateCcw size={13} />
                          Reset
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn primary"
                        style={{ padding: "4px 10px", fontSize: "0.78rem" }}
                        disabled={isCompilingView}
                        onClick={() =>
                          void compileManual(
                            currentTex,
                            activeLang,
                            layoutOptions
                          )
                        }
                      >
                        {isCompilingView ? (
                          <Loader2 size={13} className="pe-spin" />
                        ) : (
                          <RefreshCw size={13} />
                        )}
                        Recompile
                      </button>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: "4px 9px", fontSize: "0.78rem" }}
                        onClick={() => setIsEditingLatex(false)}
                      >
                        <Check size={13} />
                        Done
                      </button>
                    </div>
                  </div>
                  <LatexCodeEditor
                    key={`${activeLang}-${editorResetNonce}`}
                    ref={editorRef}
                    value={currentTex}
                    compilerError={compileError}
                    onChange={(nextVal) => {
                      if (nextVal === baseTex) {
                        setEditedLatex((prev) => {
                          if (prev[activeLang] === undefined) return prev;
                          const copy = { ...prev };
                          delete copy[activeLang];
                          return copy;
                        });
                        setPdfDirty(false);
                        return;
                      }
                      setEditedLatex((prev) => ({
                        ...prev,
                        [activeLang]: nextVal,
                      }));
                      setPdfDirty(true);
                    }}
                  />
                </div>

                <div className="pe-pane">
                  <div className="pe-pane-head">
                    <span>
                      {compileError
                        ? "LaTeX Compiler Error Log"
                        : "Live PDF Output"}
                    </span>
                    {isCompilingView ? (
                      <span className="badge partial">
                        <Loader2 size={12} className="pe-spin" />
                        {renderingLayout
                          ? "Applying layout..."
                          : "Compiling..."}
                      </span>
                    ) : compileError ? (
                      <span className="badge missing">Compile Error</span>
                    ) : pdfDirty ? (
                      <span className="badge partial">
                        Unsaved edits — Recompile
                      </span>
                    ) : pdfUrl ? (
                      <span className="badge matched">{compileBadgeText}</span>
                    ) : (
                      <span className="mono-tag">Idle</span>
                    )}
                  </div>
                  {isCompilingView ? (
                    renderCompileProgressPane()
                  ) : compileError ? (
                    renderCompileErrorPane(compileError)
                  ) : pdfUrl ? (
                    <iframe
                      className="pdf-frame"
                      src={pdfUrl}
                      title={`Live PDF Preview ${activeLang}`}
                    />
                  ) : (
                    <div
                      style={{
                        minHeight: 360,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 12,
                        color: "var(--muted)",
                        padding: 24,
                        textAlign: "center",
                      }}
                    >
                      <div>
                        Edit LaTeX on the left, then hit{" "}
                        <strong>Recompile</strong> to refresh the PDF.
                      </div>
                      <button
                        type="button"
                        className="btn primary"
                        disabled={isCompilingView}
                        onClick={() =>
                          void compileManual(
                            currentTex,
                            activeLang,
                            layoutOptions
                          )
                        }
                      >
                        {isCompilingView ? (
                          <Loader2 size={15} className="pe-spin" />
                        ) : (
                          <RefreshCw size={15} />
                        )}
                        Recompile PDF Now
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="pe-pane">
                <div className="pe-pane-head">
                  <span>
                    cv_{activeLang}.tex{" "}
                    <span className="mono-tag" style={{ marginLeft: 6 }}>
                      {currentTex.split("\n").length} lines
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn primary"
                    style={{ padding: "5px 11px", fontSize: "0.8rem" }}
                    onClick={() => setIsEditingLatex(true)}
                  >
                    <Pencil size={13} />
                    Edit
                  </button>
                </div>
                <LatexCodeEditor
                  key={`ro-${activeLang}-${editorResetNonce}`}
                  value={currentTex}
                  readOnly
                  compilerError={compileError}
                />
              </div>
            )
          ) : isCompilingView ? (
            <div className="pe-pane">{renderCompileProgressPane()}</div>
          ) : compileError ? (
            <div className="pe-pane">
              <div className="pe-pane-head">
                <span>LaTeX Compiler Error Log</span>
                <button
                  type="button"
                  className="btn primary"
                  style={{ padding: "4px 10px", fontSize: "0.78rem" }}
                  onClick={() => {
                    setViewMode("latex");
                    setIsEditingLatex(true);
                  }}
                >
                  <Pencil size={13} />
                  Fix in LaTeX Editor
                </button>
              </div>
              {renderCompileErrorPane(compileError)}
            </div>
          ) : pdfUrl ? (
            <iframe
              className="pdf-frame"
              src={pdfUrl}
              title={`CV Preview ${activeLang}`}
            />
          ) : (
            <div
              style={{
                height: 360,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--muted)",
              }}
            >
              No PDF preview rendered yet.
            </div>
          )}
        </div>
      </section>

      {currentATS && (
        <ATSScorePanel
          report={currentATS}
          busy={busy}
          onOptimize={(ids) => onOptimize(activeLang, ids)}
        />
      )}

      <div className="row-between">
        <button type="button" className="btn" onClick={onBack}>
          ← Back to Questionnaire
        </button>
      </div>
    </div>
  );
};