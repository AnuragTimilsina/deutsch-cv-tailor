---
name: deutsch-cv-tailor
description: >-
  Tailor ATS-friendly LaTeX CVs for the German job market in German (Lebenslauf),
  English, or Both from a pasted job description. Uses a Master CV plus up to 3
  Side CVs, runs an interactive gap-filling questionnaire, compiles LaTeX directly
  to PDF, and performs a final ATS score audit with user-approved optimization.
---

# Deutsch CV Tailor Skill

Use this skill when the user wants to tailor their CV for a job description in Germany (Werkstudent, Hiwi, Praktikum/Internship, or full-time) in **German (`de`)**, **English (`en`)**, or **Both (`both`)**.

## Prerequisites
- Python sibling virtual environment (recommended): `../.venv-deutsch-cv-tailor` with `requirements.txt` installed.
- At least one LLM provider configured in `backend/.env` (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, local `ollama`, or `openai_compatible`), or pass `--provider <provider> --model <model>` to any CLI command.
- Direct LaTeX → PDF compiler (`tectonic`, `xelatex`, or `pdflatex`) installed via `scripts/setup_latex.sh`.

## Grounding & Ethics Guardrails (MANDATORY)
1. **Zero Fabrication:** Never invent job titles, companies, dates, degrees, metrics, or skills that are not backed by the Master CV, active Side CVs (up to 3), saved Q&A memory, or the user's explicit questionnaire answers.
2. **German vs. English Conventions:** Read [references/german_cv_conventions.md](./references/german_cv_conventions.md) before tailoring German *Lebenslauf* outputs.
3. **User Approval for ATS Suggestions:** When `ats-check` proposes transferable or coursework suggestions, present them to the user and only pass approved suggestion IDs to `optimize`.

## Standalone CLI Workflow (No Web Server Required)

Run all commands using the sibling virtual environment's Python interpreter (`../.venv-deutsch-cv-tailor/bin/python`):

### 1. Check Environment & Profile Status
```bash
../.venv-deutsch-cv-tailor/bin/python scripts/tailor_cli.py status
```
If the user has not imported a Master CV yet:
```bash
../.venv-deutsch-cv-tailor/bin/python scripts/tailor_cli.py import-master /path/to/master_cv.pdf
```
Optionally add up to 3 Side CVs for extra verified context:
```bash
../.venv-deutsch-cv-tailor/bin/python scripts/tailor_cli.py add-side-cv /path/to/research_cv.pdf --label "Research CV"
```

### 2. Analyze Pasted Job Description & Generate Gap Questionnaire
Save the user's pasted job description to a file (e.g. `/tmp/jd.txt`) and run:
```bash
../.venv-deutsch-cv-tailor/bin/python scripts/tailor_cli.py analyze /tmp/jd.txt --lang both --company "Company" --role "Role"
```
Present the **strengths**, **gaps** (noting any covered by Side CVs), and **3–6 targeted questions** to the user. Wait for their answers (they may skip any question).

### 3. Tailor CV, Compile LaTeX → PDF, and Run Final ATS Check
Write the user's answers to a JSON file (`[{"question_id": "q1", "question": "...", "answer": "...", "target_requirement": "..."}]`) and run:
```bash
../.venv-deutsch-cv-tailor/bin/python scripts/tailor_cli.py tailor <application_id> \
  --answers-file /tmp/answers.json \
  --lang both \
  --template ats_classic \
  --save-memory
```
This outputs `.tex` and `.pdf` files for the requested language(s) along with the **ATS score**, **Before → After delta**, and **proposed ATS suggestions**. You can also re-run the ATS check standalone for any template/language:
```bash
../.venv-deutsch-cv-tailor/bin/python scripts/tailor_cli.py ats-check <application_id> --lang de --template german_moderncv
```

### 4. User-Approved ATS Optimization
Show the user the ATS score report and proposed suggestions. For any suggestions the user explicitly approves, run:
```bash
../.venv-deutsch-cv-tailor/bin/python scripts/tailor_cli.py optimize <application_id> --lang de --accept sug-1 sug-2
```
Report the final ATS score and clickable file paths to the generated `.tex` and `.pdf` files.
