import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import CodeMirror, { type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { StreamLanguage } from "@codemirror/language";
import { stex } from "@codemirror/legacy-modes/mode/stex";
import {
  forceLinting,
  linter,
  lintGutter,
  type Diagnostic,
} from "@codemirror/lint";
import { EditorView } from "@codemirror/view";
import type { LatexCompileErrorInfo } from "../api/client";

export interface LatexCodeEditorHandle {
  jumpToLine: (lineNumber: number) => void;
}

interface Props {
  value: string;
  readOnly?: boolean;
  compilerError?: LatexCompileErrorInfo | null;
  onChange?: (next: string) => void;
}

const DARK_LATEX_THEME = EditorView.theme(
  {
    "&": {
      backgroundColor: "#0b1324",
      color: "#e2e8f0",
      borderRadius: "10px",
      border: "1px solid #1e3a5f",
      overflow: "hidden",
      fontFamily:
        '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    },
    ".cm-scroller": {
      fontFamily: "inherit",
      lineHeight: "1.58",
      scrollbarColor: "#334155 #0b1324",
    },
    ".cm-content": {
      padding: "12px 0",
      caretColor: "#60a5fa",
    },
    ".cm-gutters": {
      backgroundColor: "#080e1b",
      color: "#64748b",
      borderRight: "1px solid #172540",
      paddingRight: "4px",
    },
    ".cm-gutterElement": {
      padding: "0 8px 0 10px",
      fontSize: "0.75rem",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(37, 99, 235, 0.14)",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "rgba(37, 99, 235, 0.22)",
      color: "#93c5fd",
      fontWeight: "600",
    },
    ".cm-selectionBackground, ::selection": {
      backgroundColor: "rgba(59, 130, 246, 0.32) !important",
    },
    ".cm-matchingBracket": {
      backgroundColor: "rgba(96, 165, 250, 0.24)",
      outline: "1px solid rgba(147, 197, 253, 0.65)",
      borderRadius: "2px",
    },
    ".cm-foldGutter .cm-gutterElement": {
      color: "#475569",
    },
    ".cm-diagnostic-error": {
      backgroundColor: "rgba(220, 38, 38, 0.14)",
      borderLeft: "3px solid #ef4444",
    },
    ".cm-diagnostic-warning": {
      backgroundColor: "rgba(217, 119, 6, 0.12)",
      borderLeft: "3px solid #f59e0b",
    },
    ".cm-tooltip": {
      backgroundColor: "#0f1c36",
      color: "#e2e8f0",
      border: "1px solid #2563eb",
      borderRadius: "8px",
      boxShadow: "0 12px 28px rgba(2, 6, 23, 0.55)",
    },
    ".cm-lintRange-error": {
      backgroundImage: "none",
      borderBottom: "2px wavy #f87171",
    },
    ".cm-lintRange-warning": {
      backgroundImage: "none",
      borderBottom: "2px wavy #fbbf24",
    },
    ".cm-panel.cm-search": {
      backgroundColor: "#0f1c36",
      color: "#e2e8f0",
      borderBottom: "1px solid #1e3a5f",
    },
    ".cm-panel.cm-search input, .cm-panel.cm-search button": {
      backgroundColor: "#080e1b",
      color: "#e2e8f0",
      border: "1px solid #334155",
      borderRadius: "6px",
    },
  },
  { dark: true }
);

function lintLatexDocument(
  docText: string,
  docLineAt: (line: number) => { from: number; to: number } | null,
  compilerError?: LatexCompileErrorInfo | null
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  // 1. Exact compiler diagnostic pin
  if (compilerError?.errorLine) {
    const lineObj = docLineAt(compilerError.errorLine);
    if (lineObj) {
      diagnostics.push({
        from: lineObj.from,
        to: Math.max(lineObj.from + 1, lineObj.to),
        severity: "error",
        message: `[${compilerError.compiler}] ${compilerError.message}`,
      });
    }
  }

  // 2. Local brace, environment, and unescaped & check (ignores comments)
  const braceStack: number[] = [];
  const envStack: { name: string; pos: number }[] = [];
  const lines = docText.split("\n");
  let offset = 0;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    let activeEnd = rawLine.length;
    for (let c = 0; c < rawLine.length; c++) {
      if (rawLine[c] === "%" && (c === 0 || rawLine[c - 1] !== "\\")) {
        activeEnd = c;
        break;
      }
    }
    const active = rawLine.slice(0, activeEnd);

    for (let c = 0; c < active.length; c++) {
      const ch = active[c];
      const escaped = c > 0 && active[c - 1] === "\\";
      if (escaped) continue;

      if (ch === "{") {
        braceStack.push(offset + c);
      } else if (ch === "}") {
        if (braceStack.length === 0) {
          diagnostics.push({
            from: offset + c,
            to: offset + c + 1,
            severity: "error",
            message: "Unmatched closing brace `}`",
          });
        } else {
          braceStack.pop();
        }
      } else if (
        ch === "&" &&
        !active.includes("\\begin{tabular") &&
        !active.includes("\\begin{array") &&
        !active.includes("\\begin{align")
      ) {
        diagnostics.push({
          from: offset + c,
          to: offset + c + 1,
          severity: "warning",
          message: "Raw `&` outside table/math—escape as `\\&` if literal",
        });
      }
    }

    const envRegex = /\\(begin|end)\{([^}]+)\}/g;
    let m: RegExpExecArray | null;
    while ((m = envRegex.exec(active)) !== null) {
      const kind = m[1];
      const envName = m[2];
      const pos = offset + m.index;
      if (kind === "begin") {
        envStack.push({ name: envName, pos });
      } else {
        const top = envStack[envStack.length - 1];
        if (!top) {
          diagnostics.push({
            from: pos,
            to: pos + m[0].length,
            severity: "error",
            message: `Unexpected \\end{${envName}} with no matching \\begin{${envName}}`,
          });
        } else if (top.name !== envName) {
          diagnostics.push({
            from: pos,
            to: pos + m[0].length,
            severity: "error",
            message: `Mismatched environment: expected \\end{${top.name}}, found \\end{${envName}}`,
          });
          envStack.pop();
        } else {
          envStack.pop();
        }
      }
    }

    offset += rawLine.length + 1;
  }

  for (const unclosedPos of braceStack.slice(-3)) {
    diagnostics.push({
      from: unclosedPos,
      to: unclosedPos + 1,
      severity: "error",
      message: "Unclosed opening brace `{`",
    });
  }

  for (const unclosedEnv of envStack.slice(-3)) {
    diagnostics.push({
      from: unclosedEnv.pos,
      to: unclosedEnv.pos + 6,
      severity: "warning",
      message: `Unclosed environment \\begin{${unclosedEnv.name}}`,
    });
  }

  return diagnostics;
}

export const LatexCodeEditor = forwardRef<LatexCodeEditorHandle, Props>(
  ({ value, readOnly = false, compilerError = null, onChange }, ref) => {
    const cmRef = useRef<ReactCodeMirrorRef>(null);
    const compilerErrorRef = useRef<LatexCompileErrorInfo | null>(compilerError);
    compilerErrorRef.current = compilerError;

    // Re-run linter immediately when a new compiler error arrives or clears
    useEffect(() => {
      const view = cmRef.current?.view;
      if (view) {
        forceLinting(view);
      }
    }, [compilerError]);

    useImperativeHandle(ref, () => ({
      jumpToLine(lineNumber: number) {
        const view = cmRef.current?.view;
        if (!view) return;
        const clamped = Math.max(1, Math.min(lineNumber, view.state.doc.lines));
        const line = view.state.doc.line(clamped);
        view.dispatch({
          selection: { anchor: line.from },
          effects: EditorView.scrollIntoView(line.from, { y: "center" }),
        });
        view.focus();
      },
    }));

    const extensions = useMemo(() => {
      const latexLang = StreamLanguage.define(stex);
      const latexLinter = linter(
        (view) =>
          lintLatexDocument(
            view.state.doc.toString(),
            (lineNum) => {
              if (lineNum < 1 || lineNum > view.state.doc.lines) return null;
              const l = view.state.doc.line(lineNum);
              return { from: l.from, to: l.to };
            },
            compilerErrorRef.current
          ),
        { delay: 200 }
      );
      return [
        DARK_LATEX_THEME,
        latexLang,
        latexLinter,
        lintGutter(),
        EditorView.lineWrapping,
      ];
    }, []);

    return (
      <CodeMirror
        ref={cmRef}
        value={value}
        height="clamp(380px, 62vh, 620px)"
        theme="none"
        readOnly={readOnly}
        editable={!readOnly}
        extensions={extensions}
        onChange={(val) => onChange?.(val)}
        basicSetup={{
          lineNumbers: true,
          highlightActiveLineGutter: true,
          highlightActiveLine: true,
          foldGutter: true,
          bracketMatching: true,
          closeBrackets: true,
          autocompletion: true,
          searchKeymap: true,
          history: true,
        }}
        style={{ fontSize: "0.83rem" }}
      />
    );
  }
);

LatexCodeEditor.displayName = "LatexCodeEditor";