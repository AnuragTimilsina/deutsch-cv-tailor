# German Lebenslauf vs. English CV & ATS Conventions

## 1. German *Lebenslauf* Conventions (`de`)
- **Structure:** Reverse chronological (*antichronologisch*) — most recent experience and education first.
- **Standard Section Headings (ATS-safe):**
  - `Kurzprofil` (optional 2–3 line summary)
  - `Berufserfahrung`
  - `Ausbildung`
  - `Projekte`
  - `Kenntnisse & Technologien`
  - `Sprachkenntnisse` (use CEFR levels: `Muttersprache`, `C2`, `C1`, `B2`, `B1`, `A2`)
  - `Zertifikate & Auszeichnungen`
- **Tone & Phrasing:** Never write "Ich". Use concise nominal or participial phrasing (*"Entwicklung einer FastAPI-Schnittstelle..."*, *"Optimierung der Abfragelatenz um 35 %"*). Standard English technical terms (e.g., *Machine Learning, Docker, CI/CD, React, REST API*) are natural and expected in German tech CVs.
- **Optional German Elements (Configurable Toggles):**
  - `Bewerbungsfoto` placeholder (optional; increasingly omitted at international tech firms in Germany, still common at traditional Mittelstand companies).
  - Personal details line (`Geburtsdatum`, `Staatsangehörigkeit`, `Arbeitserlaubnis`).
  - `Ort, Datum` + Name footer at the bottom of the *Lebenslauf*.
- **Grades:** German GPA scale (`1,0` best to `4,0` passing), e.g. `Note: 1,3`.

## 2. English International CV Conventions (`en`)
- **Structure:** Single-column, reverse chronological, 1 page (students/early-career) to 2 pages (experienced).
- **Bullets:** Start with strong past/present action verbs (*Engineered, Implemented, Reduced, Automated*) followed by measurable impact.
- **No photo, birth date, or signature block** by default.

## 3. ATS Parseability Rules (Both `de` and `en`)
- Single-column layout (avoid multi-column sidebars or nested tables that scramble reading order).
- Standard selectable text in PDF (verified automatically via `pypdf` after LaTeX compilation).
- Mirror exact skill keywords from the job description where factually accurate (e.g., spell out both `PostgreSQL` and `SQL` if verified).
