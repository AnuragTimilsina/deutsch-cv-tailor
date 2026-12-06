import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Code2,
  Columns2,
  Download,
  Eye,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { compileLatexBlob, exportCVBlob } from "../api/client";
import type {
  ATSScoreReport,
  GermanCVOptions,
  SingleLanguage,
  TailorResponse,
} from "../types";
import { ATSScorePanel } from "./ATSScorePanel";

interface Props {
  result: TailorResponse;
  germanOptions: GermanCVOptions;
  busy: boolean;
  optimizationRevision: number;
  onBack: () => void;
  onOptimize: (lang: SingleLanguage, acceptedIds: string[]) => void;
}

export const PreviewExportStep: React.FC<Props> = ({
  result,
  germanOptions,
  busy,
  optimizationRevision,
  onBack,
  onOptimize,
}) => {
  const availableLangs = Object.keys(result.tailored_cvs) as SingleLanguage[];
  const [activeLang, setActiveLang] = useState<SingleLanguage>(
    availableLangs[0] || "de"
  );
  const [viewMode, setViewMode] = useState<"latex" | "pdf" | "edit">("latex");
  const [editedLatex, setEditedLatex] = useState<Record<string, string>>({});
  const [autoCompile, setAutoCompile] = useState(true);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const previewCardRef = useRef<HTMLDivElement | null>(null);
  const compileAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!availableLangs.includes(activeLang) && availableLangs.length > 0) {
      setActiveLang(availableLangs[0]);
    }
  }, [availableLangs, activeLang]);

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      compileAbortRef.current?.abort();
    };
  }, [pdfUrl]);

  // Sync fresh LaTeX sources after ATS optimization or new tailoring run
  useEffect(() => {
    setEditedLatex({});
    if (optimizationRevision > 0) {
      setViewMode("edit");
      setPdfUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      previewCardRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [optimizationRevision, result.application_id]);

  const currentCV = result.tailored_cvs[activeLang];
  const baseTex = result.latex_sources[activeLang] || "";
  const currentTex = editedLatex[activeLang] ?? baseTex;
  const isModified =
    editedLatex[activeLang] !== undefined &&
    editedLatex[activeLang] !== baseTex;
  const currentATS: ATSScoreReport | undefined = result.ats_reports[activeLang];

  const compileLivePreview = useCallback(
    async (texToCompile: string, lang: SingleLanguage) => {
      compileAbortRef.current?.abort();
      const controller = new AbortController();
      compileAbortRef.current = controller;

      setExporting(true);
      setPdfError(null);
      try {
        const blob = await compileLatexBlob(
          {
            application_id: result.application_id,
            language: lang,
            latex_source: texToCompile,
          },
          controller.signal
        );
        setPdfUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setPdfError(
          err instanceof Error ? err.message : "PDF compilation failed"
        );
      } finally {
        if (compileAbortRef.current === controller) {
          setExporting(false);
        }
      }
    },
    [result.application_id]
  );

  // Debounced auto-compile while in side-by-side Edit LaTeX mode
  useEffect(() => {
    if (viewMode !== "edit" || !currentTex.trim()) return;
    if (!autoCompile && pdfUrl) return;

    const delay = pdfUrl ? 1200 : 150;
    const handle = window.setTimeout(() => {
      void compileLivePreview(currentTex, activeLang);
    }, delay);
    return () => window.clearTimeout(handle);
  }, [viewMode, currentTex, activeLang, autoCompile, compileLivePreview, pdfUrl]);

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownload = async (format: "pdf" | "tex" | "zip") => {
    setExporting(true);
    setPdfError(null);
    try {
      const overrides: Record<string, string> = {};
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
        format,
        language: format === "zip" ? undefined : activeLang,
      });
      const filename =
        format === "zip"
          ? "deutsch_cv_bundle.zip"
          : `cv_${activeLang}.${format}`;
      triggerDownload(blob, filename);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };

  const handleOpenPdfOnly = async () => {
    setViewMode("pdf");
    await compileLivePreview(currentTex, activeLang);
  };

  const handleOpenSplitEditor = () => {
    setViewMode("edit");
    void compileLivePreview(currentTex, activeLang);
  };

  const handleResetTex = () => {
    setEditedLatex((prev) => {
      const next = { ...prev };
      delete next[activeLang];
      return next;
    });
  };

  return (
    <div>
      <div className="card" ref={previewCardRef}>
        <div className="row-between" style={{ marginBottom: 14 }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>
              4. Tailored CV Preview, Live LaTeX Editor &amp; ATS
            </h2>
            <span className="muted">
              Application ID: <code>{result.application_id}</code>
              {result.saved_memory_count > 0 &&
                ` · Saved ${result.saved_memory_count} answer(s) to Q&A Memory`}
              {isModified && (
                <>
                  {" "}
                  · <span className="badge partial">Manual LaTeX Edits</span>
                </>
              )}
            </span>
          </div>

          <div className="row">
            <button
              className="btn primary"
              disabled={exporting}
              onClick={() => handleDownload("pdf")}
            >
              <Download size={15} />
              Download {activeLang.toUpperCase()} PDF
            </button>
            <button
              className="btn"
              disabled={exporting}
              onClick={() => handleDownload("tex")}
            >
              Download .tex
            </button>
            {availableLangs.length > 1 && (
              <button
                className="btn"
                disabled={exporting}
                onClick={() => handleDownload("zip")}
              >
                Download DE + EN (.zip)
              </button>
            )}
          </div>
        </div>

        {/* Language Tabs */}
        <div className="tab-bar">
          {availableLangs.map((lang) => (
            <button
              key={lang}
              className={`step-pill ${activeLang === lang ? "active" : ""}`}
              onClick={() => {
                setActiveLang(lang);
                setPdfUrl((prev) => {
                  if (prev) URL.revokeObjectURL(prev);
                  return null;
                });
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
          <div
            style={{
              padding: 13,
              borderRadius: 10,
              background: "var(--surface-tint)",
              border: "1px solid #c7d2fe",
              marginBottom: 14,
            }}
          >
            <div className="row-between" style={{ marginBottom: 6 }}>
              <strong style={{ fontSize: "0.88rem", color: "var(--primary)" }}>
                What Changed (Grounded Tailoring Log)
              </strong>
              {currentCV.side_cv_sources_used.length > 0 && (
                <span className="badge matched">
                  Side CVs used: {currentCV.side_cv_sources_used.join(", ")}
                </span>
              )}
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.86rem" }}>
              {currentCV.changelog.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {/* View Mode Bar: Read-Only LaTeX | Edit LaTeX (Side-by-Side) | Full PDF */}
        <div className="row-between" style={{ marginBottom: 12 }}>
          <div className="row">
            <button
              className={`btn ${viewMode === "latex" ? "primary" : ""}`}
              onClick={() => setViewMode("latex")}
            >
              <Code2 size={15} />
              LaTeX Source (.tex)
            </button>
            <button
              className={`btn ${viewMode === "edit" ? "primary" : ""}`}
              onClick={handleOpenSplitEditor}
            >
              <Columns2 size={15} />
              Edit LaTeX (Side-by-Side)
            </button>
            <button
              className={`btn ${viewMode === "pdf" ? "primary" : ""}`}
              disabled={exporting}
              onClick={handleOpenPdfOnly}
            >
              <Eye size={15} />
              {exporting && viewMode === "pdf"
                ? "Compiling PDF..."
                : "Full PDF Preview"}
            </button>
          </div>

          {viewMode === "edit" && (
            <div className="row">
              <label className="row" style={{ fontSize: "0.82rem" }}>
                <input
                  type="checkbox"
                  checked={autoCompile}
                  onChange={(e) => setAutoCompile(e.target.checked)}
                />
                Live Auto-Compile
              </label>
              <button
                className="btn"
                disabled={exporting}
                onClick={() => void compileLivePreview(currentTex, activeLang)}
              >
                {exporting ? (
                  <Loader2 size={14} className="spin" />
                ) : (
                  <RefreshCw size={14} />
                )}
                Recompile Now
              </button>
              {isModified && (
                <button className="btn danger" onClick={handleResetTex}>
                  <RotateCcw size={14} />
                  Reset
                </button>
              )}
            </div>
          )}
        </div>

        {pdfError && <div className="alert error">{pdfError}</div>}

        {/* Side-by-Side Live LaTeX Editor + PDF Preview */}
        {viewMode === "edit" ? (
          <div className="workbench-split" style={{ marginBottom: 0 }}>
            <div className="workbench-pane">
              <div className="workbench-pane-header">
                <span>Live LaTeX Editor (cv_{activeLang}.tex)</span>
                <span className="mono-tag">
                  {currentTex.split("\n").length} lines
                </span>
              </div>
              <textarea
                value={currentTex}
                onChange={(e) =>
                  setEditedLatex((prev) => ({
                    ...prev,
                    [activeLang]: e.target.value,
                  }))
                }
                spellCheck={false}
                style={{
                  width: "100%",
                  height: 580,
                  border: "none",
                  borderRadius: 0,
                  background: "#0b1120",
                  color: "#e2e8f0",
                  padding: 14,
                  fontFamily:
                    '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
                  fontSize: "0.79rem",
                  lineHeight: 1.55,
                  resize: "none",
                }}
              />
            </div>

            <div className="workbench-pane">
              <div className="workbench-pane-header">
                <span>Live Compiled PDF Preview</span>
                {exporting ? (
                  <span className="badge partial">
                    <Loader2 size={12} className="spin" />
                    Compiling...
                  </span>
                ) : (
                  <span className="badge matched">Ready</span>
                )}
              </div>
              {pdfUrl ? (
                <iframe
                  className="pdf-frame"
                  style={{ height: 580 }}
                  src={pdfUrl}
                  title={`Live PDF Preview ${activeLang}`}
                />
              ) : (
                <div
                  style={{
                    height: 580,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "var(--muted)",
                    padding: 20,
                    textAlign: "center",
                  }}
                >
                  {exporting
                    ? "Compiling your LaTeX into PDF..."
                    : "Click Recompile Now to render the PDF preview."}
                </div>
              )}
            </div>
          </div>
        ) : viewMode === "pdf" && pdfUrl ? (
          <iframe
            className="pdf-frame"
            src={pdfUrl}
            title={`CV Preview ${activeLang}`}
          />
        ) : (
          <pre className="code-box">{currentTex}</pre>
        )}
      </div>

      {currentATS && (
        <ATSScorePanel
          report={currentATS}
          busy={busy}
          onOptimize={(ids) => onOptimize(activeLang, ids)}
        />
      )}

      <div className="row-between">
        <button className="btn" onClick={onBack}>
          ← Back to Questionnaire
        </button>
      </div>
    </div>
  );
};
