import React, { useEffect, useRef, useState } from "react";
import { exportCVBlob } from "../api/client";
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
  const [viewMode, setViewMode] = useState<"pdf" | "latex">("latex");
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const previewCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!availableLangs.includes(activeLang) && availableLangs.length > 0) {
      setActiveLang(availableLangs[0]);
    }
  }, [availableLangs, activeLang]);

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  // After ATS optimization completes, jump straight to the updated LaTeX preview and clear stale PDF
  useEffect(() => {
    if (optimizationRevision > 0) {
      setViewMode("latex");
      setPdfUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      previewCardRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [optimizationRevision]);

  const currentCV = result.tailored_cvs[activeLang];
  const currentTex = result.latex_sources[activeLang] || "";
  const currentATS: ATSScoreReport | undefined = result.ats_reports[activeLang];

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
      const blob = await exportCVBlob({
        application_id: result.application_id,
        tailored_cvs: result.tailored_cvs,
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

  const handlePreviewPdf = async () => {
    setExporting(true);
    setPdfError(null);
    try {
      const blob = await exportCVBlob({
        application_id: result.application_id,
        tailored_cvs: result.tailored_cvs,
        german_options: germanOptions,
        format: "pdf",
        language: activeLang,
      });
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(URL.createObjectURL(blob));
      setViewMode("pdf");
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : "PDF preview unavailable"
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <div className="card" ref={previewCardRef}>
        <div className="row-between" style={{ marginBottom: 12 }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>
              4. Tailored CV Preview, Export &amp; ATS Optimization
            </h2>
            <span className="muted">
              Application ID: <code>{result.application_id}</code>
              {result.saved_memory_count > 0 &&
                ` · Saved ${result.saved_memory_count} answer(s) to Q&A Memory`}
            </span>
          </div>

          <div className="row">
            <button
              className="btn primary"
              disabled={exporting}
              onClick={() => handleDownload("pdf")}
            >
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
                setViewMode("latex");
              }}
            >
              {lang === "de" ? "Deutsch (Lebenslauf)" : "English (CV)"}
              {result.ats_reports[lang] &&
                ` · ATS ${result.ats_reports[lang].overall_score}%`}
            </button>
          ))}
        </div>

        {pdfError && <div className="alert error">{pdfError}</div>}

        {/* Changelog & Side CV Attribution */}
        {currentCV && (
          <div
            style={{
              padding: 12,
              borderRadius: 8,
              background: "var(--surface-alt)",
              marginBottom: 14,
            }}
          >
            <div className="row-between" style={{ marginBottom: 6 }}>
              <strong>What Changed (Grounded Tailoring Log)</strong>
              {currentCV.side_cv_sources_used.length > 0 && (
                <span className="badge matched">
                  Side CVs used: {currentCV.side_cv_sources_used.join(", ")}
                </span>
              )}
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.88rem" }}>
              {currentCV.changelog.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {/* View Toggle: LaTeX vs Compiled PDF */}
        <div className="row" style={{ marginBottom: 10 }}>
          <button
            className={`btn ${viewMode === "latex" ? "primary" : ""}`}
            onClick={() => setViewMode("latex")}
          >
            LaTeX Source (.tex)
          </button>
          <button
            className={`btn ${viewMode === "pdf" ? "primary" : ""}`}
            disabled={exporting}
            onClick={handlePreviewPdf}
          >
            {exporting ? "Compiling PDF..." : "Compile & Preview PDF"}
          </button>
        </div>

        {viewMode === "pdf" && pdfUrl ? (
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
