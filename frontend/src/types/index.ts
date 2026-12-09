export type LanguageMode = "de" | "en" | "both";
export type SingleLanguage = "de" | "en";

export interface ContactInfo {
  full_name: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
  website: string;
  date_of_birth: string;
  nationality: string;
  work_permit: string;
}

export interface ExperienceItem {
  role: string;
  company: string;
  location: string;
  start_date: string;
  end_date: string;
  bullets: string[];
}

export interface EducationItem {
  degree: string;
  institution: string;
  location: string;
  start_date: string;
  end_date: string;
  grade: string;
  thesis: string;
  highlights: string[];
}

export interface ProjectItem {
  name: string;
  role: string;
  date: string;
  tech_stack: string[];
  link: string;
  bullets: string[];
}

export interface SkillGroup {
  category: string;
  items: string[];
}

export interface SpokenLanguage {
  language: string;
  level: string;
}

export interface CertificationItem {
  name: string;
  issuer: string;
  date: string;
}

export interface PublicationItem {
  title: string;
  authors: string;
  venue: string;
  date: string;
  link: string;
  summary: string;
}

export interface MasterCV {
  contact: ContactInfo;
  summary: string;
  experience: ExperienceItem[];
  education: EducationItem[];
  projects: ProjectItem[];
  publications: PublicationItem[];
  skills: SkillGroup[];
  languages: SpokenLanguage[];
  certifications: CertificationItem[];
  hobbies: string[];
  additional_notes: string;
}

export interface SideCV {
  id: string;
  label: string;
  source_type: "pdf" | "tex" | "text";
  filename: string;
  content: string;
  active: boolean;
  created_at: string;
}

export interface QAMemoryEntry {
  id: string;
  question: string;
  answer: string;
  topic: string;
  created_at: string;
}

export interface ProfileBundle {
  master_cv: MasterCV;
  side_cvs: SideCV[];
  qa_memory: QAMemoryEntry[];
  has_photo?: boolean;
}

export interface GermanCVOptions {
  include_photo_placeholder: boolean;
  include_personal_details: boolean;
  include_signature_block: boolean;
  signature_place: string;
  signature_date: string;
}

export type PhotoShape = "rectangle" | "rounded" | "circle";

export interface LayoutStyleOptions {
  template_id: string;
  accent_color: string;
  include_photo: boolean;
  photo_shape: PhotoShape;
}

export interface LatexTemplateSpec {
  id: string;
  name: string;
  short_name: string;
  description: string;
  supports_photo: boolean;
  ats_optimized: boolean;
  default_photo_shape: PhotoShape;
  recommended_for: string;
}

export interface RenderPreviewResponse {
  latex_source: string;
  template_id: string;
  photo_embedded: boolean;
}

export interface PastedJobInput {
  description: string;
  role_title: string;
  company: string;
  source_url: string;
}

export interface ParsedJobRequirements {
  role_title: string;
  company: string;
  detected_language: "de" | "en" | "mixed";
  seniority: string;
  must_have_skills: string[];
  nice_to_have_skills: string[];
  responsibilities: string[];
  ats_keywords: string[];
  language_requirements: string[];
}

export interface GapItem {
  requirement: string;
  category: "likely_unmentioned" | "hard_gap";
  reason: string;
  found_in_side_cv?: string | null;
}

export interface QuestionnaireQuestion {
  id: string;
  question: string;
  target_requirement: string;
  hint: string;
}

export interface QuestionnaireAnswer {
  question_id: string;
  question: string;
  answer: string;
  target_requirement: string;
}

export interface AnalyzeResponse {
  application_id: string;
  job_requirements: ParsedJobRequirements;
  baseline_ats_score: number;
  strengths: string[];
  gaps: GapItem[];
  questions: QuestionnaireQuestion[];
  active_side_cvs_used: string[];
}

export interface TailoredCV {
  language: SingleLanguage;
  cv: MasterCV;
  changelog: string[];
  side_cv_sources_used: string[];
}

export interface KeywordMatch {
  keyword: string;
  priority: "must_have" | "nice_to_have" | "general";
  status: "matched" | "partial" | "missing";
  evidence: string;
}

export interface FormatCheckItem {
  name: string;
  passed: boolean;
  detail: string;
}

export interface ATSSuggestion {
  id: string;
  keyword: string;
  suggestion_type:
    | "rephrase_existing"
    | "transferable_skill"
    | "coursework_highlight";
  rationale: string;
  proposed_addition: string;
  target_section: string;
}

export interface ATSScoreReport {
  language: SingleLanguage;
  overall_score: number;
  baseline_score?: number | null;
  score_delta?: number | null;
  keyword_score: number;
  format_score: number;
  semantic_score: number;
  pdf_parseable: boolean;
  page_count?: number | null;
  keywords: KeywordMatch[];
  format_checks: FormatCheckItem[];
  suggestions: ATSSuggestion[];
  summary: string;
}

export interface TailorResponse {
  application_id: string;
  language_mode: LanguageMode;
  tailored_cvs: Partial<Record<SingleLanguage, TailoredCV>>;
  latex_sources: Partial<Record<SingleLanguage, string>>;
  ats_reports: Partial<Record<SingleLanguage, ATSScoreReport>>;
  saved_memory_count: number;
  model_used?: string | null;
}

export interface ATSOptimizeResponse {
  tailored_cv: TailoredCV;
  ats_report: ATSScoreReport;
  latex_source: string;
  pdf_available: boolean;
  compiler_used?: string | null;
}

export interface ApplicationSummary {
  application_id: string;
  company: string;
  role_title: string;
  custom_title?: string;
  pinned?: boolean;
  language_mode: LanguageMode;
  baseline_ats_score?: number | null;
  latest_ats_scores: Record<string, number>;
  updated_at: string;
}

export interface ApplicationRecord {
  application_id: string;
  job: PastedJobInput;
  job_requirements: ParsedJobRequirements;
  custom_title?: string;
  pinned?: boolean;
  language_mode: LanguageMode;
  baseline_ats_score?: number | null;
  selected_side_cv_ids?: string[] | null;
  german_options?: GermanCVOptions;
  layout_options?: LayoutStyleOptions;
  questions: QuestionnaireQuestion[];
  answers: QuestionnaireAnswer[];
  tailored_cvs: Partial<Record<SingleLanguage, TailoredCV>>;
  latex_sources: Partial<Record<SingleLanguage, string>>;
  ats_reports: Partial<Record<SingleLanguage, ATSScoreReport>>;
  created_at: string;
  updated_at: string;
}

export type LLMProviderId =
  | "gemini"
  | "openai"
  | "anthropic"
  | "ollama"
  | "openai_compatible";

export interface ProviderHealthInfo {
  id: LLMProviderId;
  label: string;
  configured: boolean;
  default_model: string;
  preset_models: string[];
  requires_api_key: boolean;
  supports_pdf: boolean;
  default_base_url: string;
}

export interface HealthStatus {
  status: string;
  default_provider?: LLMProviderId;
  any_provider_configured?: boolean;
  providers?: Partial<Record<LLMProviderId, ProviderHealthInfo>>;
  gemini_configured: boolean;
  default_model: string;
  latex_compiler: string | null;
  latex_compiler_path?: string | null;
  max_side_cvs: number;
}

export interface SessionLLMConfig {
  provider: LLMProviderId;
  apiKeys: Partial<Record<LLMProviderId, string>>;
  models: Partial<Record<LLMProviderId, string>>;
  baseUrls: Partial<Record<LLMProviderId, string>>;
}

export type SessionGeminiConfig = SessionLLMConfig;

export interface LLMTestResult {
  ok: boolean;
  provider: LLMProviderId;
  model: string;
  latency_ms: number;
  detail: string;
}

export interface OllamaModelsResponse {
  reachable: boolean;
  base_url: string;
  models: string[];
  error?: string | null;
}

export interface ProviderModelsResponse {
  reachable: boolean;
  provider: LLMProviderId;
  models: string[];
  from_cache: boolean;
  error?: string | null;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  level: "info" | "warning" | "error";
  source: string;
  message: string;
  detail: string;
}
