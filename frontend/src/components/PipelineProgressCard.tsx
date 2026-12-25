import React, { useMemo } from "react";
import { CheckCircle2, Cpu, Loader2, X } from "lucide-react";

export interface PipelineTaskState {
  title: string;
  subtitle: string;
  stages: [string, string, string, string];
  stage: 1 | 2 | 3 | 4;
  elapsedSeconds: number;
}

interface Props {
  task: PipelineTaskState;
  onCancel?: () => void;
}

const PIPELINE_CARD_CSS = `
  @keyframes ppc-spin {
    to { transform: rotate(360deg); }
  }

  @keyframes ppc-shimmer {
    0% { transform: translateX(-120%); }
    100% { transform: translateX(260%); }
  }

  @keyframes ppc-pulse-ring {
    0% { box-shadow: 0 0 0 0 rgba(96, 165, 250, 0.55); }
    70% { box-shadow: 0 0 0 8px rgba(96, 165, 250, 0); }
    100% { box-shadow: 0 0 0 0 rgba(96, 165, 250, 0); }
  }

  @keyframes ppc-enter {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .ppc-shell {
    position: relative;
    border-radius: var(--radius, 14px);
    border: 1px solid rgba(147, 197, 253, 0.34);
    background:
      radial-gradient(circle at 88% 12%, rgba(37, 99, 235, 0.24), transparent 48%),
      var(--sidebar-bg, #0b1324);
    color: var(--sidebar-text, #f8fafc);
    box-shadow:
      0 18px 40px rgba(15, 23, 42, 0.22),
      inset 0 1px 0 rgba(255, 255, 255, 0.08);
    overflow: hidden;
    animation: ppc-enter 260ms cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  .ppc-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
    padding: 18px 20px 14px;
  }

  .ppc-left {
    display: flex;
    align-items: center;
    gap: 13px;
    min-width: 0;
  }

  .ppc-orb {
    width: 42px;
    height: 42px;
    border-radius: 12px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: rgba(37, 99, 235, 0.24);
    border: 1px solid rgba(147, 197, 253, 0.45);
    color: #93c5fd;
    flex-shrink: 0;
    animation: ppc-pulse-ring 2.1s infinite;
  }

  .ppc-spin {
    animation: ppc-spin 1s linear infinite;
  }

  .ppc-title {
    margin: 0;
    font-size: 1.02rem;
    font-weight: 700;
    letter-spacing: -0.01em;
    color: #ffffff;
  }

  .ppc-meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 3px;
    font-size: 0.8rem;
    color: var(--sidebar-muted, #94a3b8);
  }

  .ppc-timer {
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.75rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(15, 23, 42, 0.7);
    border: 1px solid rgba(147, 197, 253, 0.28);
    color: #dbeafe;
  }

  .ppc-cancel-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 12px;
    border-radius: 9px;
    border: 1px solid rgba(248, 113, 113, 0.45);
    background: rgba(220, 38, 38, 0.16);
    color: #fecaca;
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 140ms ease, transform 140ms ease;
  }

  .ppc-cancel-btn:hover {
    background: rgba(220, 38, 38, 0.3);
    transform: translateY(-1px);
  }

  .ppc-meter-wrap {
    padding: 0 20px 16px;
  }

  .ppc-meter-labels {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 0.74rem;
    font-weight: 600;
    color: #cbd5e1;
    margin-bottom: 7px;
  }

  .ppc-track {
    position: relative;
    height: 10px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.09);
    border: 1px solid rgba(147, 197, 253, 0.2);
    overflow: hidden;
  }

  .ppc-fill {
    position: relative;
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, #1d4ed8 0%, #3b82f6 55%, #93c5fd 100%);
    transition: width 420ms cubic-bezier(0.22, 1, 0.36, 1);
    overflow: hidden;
  }

  .ppc-fill::after {
    content: "";
    position: absolute;
    inset: 0;
    width: 45%;
    background: linear-gradient(
      90deg,
      transparent,
      rgba(255, 255, 255, 0.42),
      transparent
    );
    animation: ppc-shimmer 1.8s ease-in-out infinite;
  }

  .ppc-rail {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    padding: 0 20px 18px;
  }

  @media (max-width: 780px) {
    .ppc-rail {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .ppc-step {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 9px 11px;
    border-radius: 10px;
    border: 1px solid rgba(148, 163, 184, 0.18);
    background: rgba(255, 255, 255, 0.03);
    font-size: 0.78rem;
    color: var(--sidebar-muted, #94a3b8);
    transition: border-color 180ms ease, background-color 180ms ease, color 180ms ease;
  }

  .ppc-step.done {
    border-color: rgba(52, 211, 153, 0.35);
    background: rgba(16, 185, 129, 0.11);
    color: #a7f3d0;
  }

  .ppc-step.active {
    border-color: rgba(96, 165, 250, 0.65);
    background: rgba(37, 99, 235, 0.22);
    color: #ffffff;
    font-weight: 600;
  }

  .ppc-step-num {
    width: 20px;
    height: 20px;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.7rem;
    font-weight: 700;
    background: rgba(255, 255, 255, 0.08);
    color: #cbd5e1;
    flex-shrink: 0;
  }

  .ppc-step-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (prefers-reduced-motion: reduce) {
    .ppc-shell,
    .ppc-orb,
    .ppc-spin,
    .ppc-fill::after {
      animation: none !important;
    }
  }
`;

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60)
    .toString()
    .padStart(2, "0");
  const s = (safe % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

const STAGE_PCT: Record<1 | 2 | 3 | 4, number> = {
  1: 20,
  2: 48,
  3: 76,
  4: 95,
};

export const PipelineProgressCard: React.FC<Props> = ({ task, onCancel }) => {
  const progressPct = STAGE_PCT[task.stage] ?? 20;
  const currentStageLabel = useMemo(
    () => task.stages[task.stage - 1] || "Processing",
    [task.stages, task.stage]
  );

  return (
    <section
      className="ppc-shell"
      aria-live="polite"
      aria-label={task.title}
    >
      <style>{PIPELINE_CARD_CSS}</style>

      <div className="ppc-top">
        <div className="ppc-left">
          <div className="ppc-orb" aria-hidden="true">
            <Cpu size={20} className="ppc-spin" />
          </div>
          <div style={{ minWidth: 0 }}>
            <h3 className="ppc-title">{task.title}</h3>
            <div className="ppc-meta">
              <span>{task.subtitle}</span>
              <span className="ppc-timer">ELAPSED {formatTimer(task.elapsedSeconds)}</span>
            </div>
          </div>
        </div>

        {onCancel && (
          <button
            type="button"
            className="ppc-cancel-btn"
            onClick={onCancel}
          >
            <X size={14} />
            Abort Run
          </button>
        )}
      </div>

      <div className="ppc-meter-wrap">
        <div className="ppc-meter-labels">
          <span>
            Stage {task.stage} of 4 · {currentStageLabel}
          </span>
          <span
            style={{
              fontFamily:
                '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
              color: "#93c5fd",
            }}
          >
            {progressPct}%
          </span>
        </div>

        <div
          className="ppc-track"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${task.title} progress`}
        >
          <div className="ppc-fill" style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      <div className="ppc-rail">
        {task.stages.map((label, idx) => {
          const stepNum = idx + 1;
          const isDone = task.stage > stepNum;
          const isActive = task.stage === stepNum;
          return (
            <div
              key={`${stepNum}-${label}`}
              className={`ppc-step ${isDone ? "done" : isActive ? "active" : ""
                }`}
              title={label}
            >
              {isDone ? (
                <CheckCircle2 size={15} color="#34d399" style={{ flexShrink: 0 }} />
              ) : isActive ? (
                <Loader2 size={15} className="ppc-spin" style={{ flexShrink: 0 }} />
              ) : (
                <span className="ppc-step-num">{stepNum}</span>
              )}
              <span className="ppc-step-label">{label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
};