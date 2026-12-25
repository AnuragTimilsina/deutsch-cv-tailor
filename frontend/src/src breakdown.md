# `src/` Architecture & Breakdown

This document maps out the modularized frontend structure under `src/`, showing where each responsibility lives, how state flows through the wizard, and where to make edits safely.

---

## Directory Map

```text
src/
├── App.tsx                          # Top-level state orchestration, workflow handlers, step/modal routing
├── api/
│   └── client.ts                    # Backend HTTP client (profile, jobs, tailoring, ATS, logs, photos)
├── components/
│   ├── ActivityLogPanel.tsx         # Diagnostics log drawer/panel
│   ├── HistorySidebar.tsx           # Saved applications list, pin/rename/delete, provider status
│   ├── JobInputStep.tsx             # Step 2: JD paste, language mode, German CV options
│   ├── MasterProfileStep.tsx        # Step 1: Master CV import/edit, Side CVs, Q&A memory, photo
│   ├── PhotoCropModal.tsx           # Profile photo cropping & aspect selection modal
│   ├── PipelineProgressCard.tsx     # Multi-stage progress card for long-running tasks
│   ├── PreviewExportStep.tsx        # Step 4: PDF/LaTeX preview, template switcher, ATS optimization
│   ├── QuestionnaireStep.tsx        # Step 3: Gap-analysis Q&A editor & memory toggle
│   └── SettingsModal.tsx            # LLM provider, API key, model, and base URL configuration
├── constants/
│   └── appDefaults.ts               # Storage keys, provider labels, empty/default state shapes
├── hooks/
│   ├── useDiagnosticsLogs.ts        # Diagnostics log state, fetching, clearing, severity counts
│   └── useTimedProgress.ts          # Abortable elapsed-time stage ticker for imports & pipelines
├── types/
│   └── index.ts                     # Shared TypeScript interfaces for API payloads & UI state
└── utils/
    └── llmSession.ts                # Safe sessionStorage helpers, hydration, readiness & stage math
```

---

## Where Is What

### 1. Entry & Orchestration (`src/App.tsx`)

- **Owns:** Active wizard step (`1 | 2 | 3 | 4`), `busy` / `error` / `notice` banners, profile assets (`masterCV`, `sideCVs`, `qaMemory`, `hasPhoto`), workflow state (`job`, `languageMode`, `germanOptions`, `layoutOptions`, `analysis`, `answers`, `tailorResult`), and race-condition guards (`loadAppSeqRef`, `uploadedUrlRef`).
- **Coordinates:** Step 1–4 actions (`handleImportMaster`, `handleAnalyze`, `handleTailor`, `handleOptimizeATS`), history actions (`handleLoadApplication`, `handlePinApplication`, `handleRenameApplication`, `handleDeleteApplication`, `handleNewApplication`), and modal/drawer visibility.
- **Does _not_ own:** Raw `sessionStorage` parsing, provider readiness rules, timer intervals, or log filtering.

### 2. Constants & Defaults (`src/constants/appDefaults.ts`)

- **Storage keys:** `LLM_SESSION_STORAGE_KEY`, `SETUP_DISMISSED_KEY` (tab-scoped via `sessionStorage`).
- **Provider metadata:** `VALID_PROVIDERS`, `PROVIDER_SHORT_LABELS`.
- **Initial shapes:** `EMPTY_CV`, `EMPTY_JOB`, `DEFAULT_LANGUAGE_MODE`, `DEFAULT_LLM_SESSION`, `DEFAULT_LAYOUT_OPTIONS`, `DEFAULT_GERMAN_OPTIONS`.
- **Shared types:** `Step`, `UploadedSource`.

### 3. Session & Readiness Utilities (`src/utils/llmSession.ts`)

- **`sessionStore`:** Fault-tolerant `sessionStorage` wrapper (safe under private browsing/quota errors).
- **`loadStoredLLMSession()`:** Hydrates and validates persisted LLM session config.
- **`mergeBackendDefaults()`:** Fills missing model/base URL defaults from `/health` on first load.
- **`checkProviderReady()`:** Determines whether the selected LLM provider can run (session key, env key, Ollama, or local OpenAI-compatible URL).
- **`computeStage()`:** Maps elapsed seconds onto stages `1..4` using cumulative thresholds.

### 4. Custom Hooks (`src/hooks/`)

- **`useTimedProgress.ts`:** Reusable abortable timer hook driving `PipelineProgressCard` and `ImportProgressState` with `start`, `stop`, and `cancel`.
- **`useDiagnosticsLogs.ts`:** Manages `logs`, `logsOpen`, `toggleLogs`, `refreshLogs`, `handleClearLogs`, and memoized `errorCount` / `warningCount`.

### 5. Workflow Steps & Modals (`src/components/`)

- **Step 1 (`MasterProfileStep.tsx` + `PhotoCropModal.tsx`):** CV import/editing, Side CV toggles/uploads, Q&A memory management, and cropped photo upload.
- **Step 2 (`JobInputStep.tsx`):** Job description entry, DE/EN/Both selection, and German CV formatting flags.
- **Step 3 (`QuestionnaireStep.tsx`):** Gap questions, answer inputs, and "save to memory" toggle.
- **Step 4 (`PreviewExportStep.tsx`):** Compiled PDF iframe, editable LaTeX source, template/layout controls, and ATS optimization loop.
- **Chrome (`HistorySidebar.tsx`, `SettingsModal.tsx`, `ActivityLogPanel.tsx`, `PipelineProgressCard.tsx`):** Persistent navigation, provider setup, diagnostics, and progress feedback.

---

## Data Flow & Guardrails

1. **Bootstrap (`App.tsx` `useEffect`):** Fetches `/health`, profile, applications, logs, and templates in parallel via `Promise.allSettled`, applies backend defaults only when no session config is stored yet, and prompts `SettingsModal` if no provider is ready and setup wasn't dismissed.
2. **Stale-Load Protection:** `handleLoadApplication` increments `loadAppSeqRef` so switching applications rapidly cannot let an earlier response overwrite a newer selection.
3. **Media Cleanup:** `uploadedUrlRef` tracks the active PDF object URL and revokes it on unmount or replacement to prevent memory leaks.
4. **Draft Preservation:** `refreshProfileAndApps()` updates Side CVs, Q&A memory, photo status, and history without clobbering in-progress `masterCV` edits.
