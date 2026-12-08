import React from "react";
import { CheckCircle2, Loader2, X } from "lucide-react";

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

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

export const PipelineProgressCard: React.FC<Props> = ({ task, onCancel }) => {
  const progressPct =
    task.stage === 1
      ? 18
      : task.stage === 2
      ? 48
      : task.stage === 3
      ? 78
      : 94;

  return (
    <div className="pipeline-card">
      <div className="row-between">
        <div className="row">
          <Loader2 size={18} className="spin" color="var(--primary)" />
          <div>
            <strong style={{ fontSize: "0.95rem" }}>{task.title}</strong>
            <div className="muted" style={{ fontSize: "0.78rem" }}>
              {task.subtitle} · Elapsed{" "}
              <span className="mono-tag">
                {formatTimer(task.elapsedSeconds)}
              </span>
            </div>
          </div>
        </div>
        {onCancel && (
          <button className="btn danger" onClick={onCancel}>
            <X size={15} />
            Cancel
          </button>
        )}
      </div>

      <div
        className="pipeline-bar-track"
        role="progressbar"
        aria-valuenow={progressPct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="pipeline-bar-fill"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="pipeline-steps">
        {task.stages.map((label, idx) => {
          const stepNum = idx + 1;
          const isDone = task.stage > stepNum;
          const isActive = task.stage === stepNum;
          return (
            <div
              key={stepNum}
              className={`pipeline-step ${
                isDone ? "done" : isActive ? "active" : ""
              }`}
            >
              {isDone ? (
                <CheckCircle2 size={14} />
              ) : isActive ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <span className="mono-tag">{stepNum}</span>
              )}
              <span>{label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
