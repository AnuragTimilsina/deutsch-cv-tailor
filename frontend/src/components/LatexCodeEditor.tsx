import React, {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import CodeMirror, { type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { StreamLanguage } from "@codemirror/language";
import { stex } from "@codemirror/legacy-modes/mode/stex";
import { linter, lintGutter, type Diagnostic } from "@codemirror/lint";
import { oneDark } from "@codemirror/theme-one-dark";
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

function lintLatexDocument(
  docText: string,
  docLineAt: (line: number) => { from: number; to: number } | null,
  compilerError?: LatexCompileErrorInfo | null
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  // 1. Surface exact compiler error line directly inside the editor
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

  // 2. Fast local brace & environment balance linter (ignores LaTeX comments)
  const braceStack: number[] = [];
  const envStack: { name: string; pos: number }[] = [];
  const lines = docText.split("\n");
  let offset = 0;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    // Strip unescaped % comments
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
        { delay: 250 }
      );
      return [latexLang, latexLinter, lintGutter(), EditorView.lineWrapping];
    }, []);

    return (
      <CodeMirror
        ref={cmRef}
        value={value}
        height="clamp(360px, 60vh, 580px)"
        theme={oneDark}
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
        style={{ fontSize: "0.82rem" }}
      />
    );
  }
);

LatexCodeEditor.displayName = "LatexCodeEditor";
