import type {
    GermanCVOptions,
    LanguageMode,
    LayoutStyleOptions,
    LLMProviderId,
    MasterCV,
    PastedJobInput,
    SessionLLMConfig,
} from "../types";

/** Wizard steps in the main CV tailoring flow. */
export type Step = 1 | 2 | 3 | 4;

/** Local preview metadata for the file most recently imported into Master CV. */
export interface UploadedSource {
    filename: string;
    isPdf: boolean;
    objectUrl?: string;
    textContent?: string;
}

/** sessionStorage keys so API keys/config stay scoped to the browser tab. */
export const LLM_SESSION_STORAGE_KEY = "deutsch_cv_tailor_llm_session_v1";
export const SETUP_DISMISSED_KEY = "deutsch_cv_tailor_setup_dismissed_v1";

export const VALID_PROVIDERS: LLMProviderId[] = [
    "gemini",
    "openai",
    "anthropic",
    "ollama",
    "openai_compatible",
];

export const PROVIDER_SHORT_LABELS: Record<LLMProviderId, string> = {
    gemini: "Gemini",
    openai: "OpenAI",
    anthropic: "Claude",
    ollama: "Ollama",
    openai_compatible: "OpenAI-Compat",
};

export const EMPTY_CV: MasterCV = {
    contact: {
        full_name: "",
        headline: "",
        email: "",
        phone: "",
        location: "",
        linkedin: "",
        github: "",
        website: "",
        date_of_birth: "",
        nationality: "",
        work_permit: "",
    },
    summary: "",
    experience: [],
    education: [],
    projects: [],
    publications: [],
    skills: [],
    languages: [],
    certifications: [],
    hobbies: [],
    additional_notes: "",
};

export const EMPTY_JOB: PastedJobInput = {
    description: "",
    role_title: "",
    company: "",
    source_url: "",
};

export const DEFAULT_LANGUAGE_MODE: LanguageMode = "both";

export const DEFAULT_LLM_SESSION: SessionLLMConfig = {
    provider: "gemini",
    apiKeys: {},
    models: { gemini: "gemini-3.5-flash-lite" },
    baseUrls: {
        ollama: "http://127.0.0.1:11434",
        openai_compatible: "https://openrouter.ai/api/v1",
    },
};

export const DEFAULT_LAYOUT_OPTIONS: LayoutStyleOptions = {
    template_id: "ats_classic",
    accent_color: "#183A63",
    include_photo: false,
    photo_shape: "rounded",
};

export const DEFAULT_GERMAN_OPTIONS: GermanCVOptions = {
    include_photo_placeholder: false,
    include_personal_details: false,
    include_signature_block: true,
    signature_place: "",
    signature_date: "",
};
