import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Code2,
  Download,
  Eye,
  Loader2,
  Pencil,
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
  const [viewMode, setViewMode] = useState<"latex" | "pdf">("latex");
  const [isEditingLatex, setIsEditingLatex] = useState(false);
  const [editedLatex, setEditedLatex] = useState<Record<string, string>>({});
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfDirty, setPdfDirty] = useState(false);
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
    setPdfDirty(false);
    if (optimizationRevision > 0) {
      setViewMode("latex");
      setIsEditingLatex(false);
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

  const compileManual = useCallback(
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
        setPdfDirty(false);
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
    setIsEditingLatex(false);
    if (!pdfUrl || pdfDirty) {
      await compileManual(currentTex, activeLang);
    }
  };

  const handleResetTex = () => {
    setEditedLatex((prev) => {
      const next = { ...prev };
      delete next[activeLang];
      return next;
    });
    setPdfDirty(true);
  };

  return (
    <div>
      <div className="card" ref={previewCardRef}>
        <div className="row-between" style={{ marginBottom: 14 }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>
              4. Tailored CV Preview, LaTeX Editor &amp; ATS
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
                setPdfDirty(true);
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

        {/* Clean 2-tab View Bar: LaTeX Source (.tex) | Full PDF Preview */}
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
        </div>

        {pdfError && <div className="alert error">{pdfError}</div>}

        {/* LaTeX Source View: Full Source by default; clicking Edit opens Side-by-Side with manual Recompile */}
        {viewMode === "latex" ? (
          isEditingLatex ? (
            <div className="workbench-split" style={{ marginBottom: 0 }}>
              <div className="workbench-pane">
                <div className="workbench-pane-header">
                  <span>Editing cv_{activeLang}.tex</span>
                  <div className="row" style={{ gap: 6 }}>
                    {isModified && (
                      <button
                        className="btn danger"
                        style={{ padding: "4px 9px", fontSize: "0.78rem" }}
                        onClick={handleResetTex}
                      >
                        <RotateCcw size={13} />
                        Reset
                      </button>
                    )}
                    <button
                      className="btn primary"
                      style={{ padding: "4px 10px", fontSize: "0.78rem" }}
                      disabled={exporting}
                      onClick={() => void compileManual(currentTex, activeLang)}
                    >
                      {exporting ? (
                        <Loader2 size={13} className="spin" />
                      ) : (
                        <RefreshCw size={13} />
                      )}
                      Recompile
                    </button>
                    <button
                      className="btn"
                      style={{ padding: "4px 9px", fontSize: "0.78rem" }}
                      onClick={() => setIsEditingLatex(false)}
                    >
                      <Check size={13} />
                      Done
                    </button>
                  </div>
                </div>
                <textarea
                  value={currentTex}
                  onChange={(e) => {
                    setEditedLatex((prev) => ({
                      ...prev,
                      [activeLang]: e.target.value,
                    }));
                    setPdfDirty(true);
                  }}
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
                  <span>PDF Preview</span>
                  {exporting ? (
                    <span className="badge partial">
                      <Loader2 size={12} className="spin" />
                      Compiling...
                    </span>
                  ) : pdfDirty ? (
                    <span className="badge partial">
                      Unsaved edits — click Recompile
                    </span>
                  ) : pdfUrl ? (
                    <span className="badge matched">Up to date</span>
                  ) : (
                    <span className="mono-tag">Not compiled yet</span>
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
                      Edit your LaTeX on the left and click{" "}
                      <strong>Recompile</strong> whenever you want to render the
                      PDF preview.
                    </div>
                    <button
                      className="btn primary"
                      disabled={exporting}
                      onClick={() => void compileManual(currentTex, activeLang)}
                    >
                      {exporting ? (
                        <Loader2 size={15} className="spin" />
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
            <div className="workbench-pane">
              <div className="workbench-pane-header">
                <span>
                  cv_{activeLang}.tex{" "}
                  <span className="mono-tag" style={{ marginLeft: 6 }}>
                    {currentTex.split("\n").length} lines
                  </span>
                </span>
                <button
                  className="btn primary"
                  style={{ padding: "5px 11px", fontSize: "0.8rem" }}
                  onClick={() => setIsEditingLatex(true)}
                >
                  <Pencil size={13} />
                  Edit
                </button>
              </div>
              <pre className="code-box" style={{ borderRadius: 0 }}>
                {currentTex}
              </pre>
            </div>
          )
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
            {exporting ? "Compiling PDF..." : "No PDF preview rendered yet."}
          </div>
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
