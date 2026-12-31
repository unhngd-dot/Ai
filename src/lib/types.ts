export type Role = "user" | "assistant" | "system";
export type EngineKind = "openai" | "anthropic" | "gemini";

export interface ProviderDef {
  id: string;
  name: string;
  blurb: string;
  engine: EngineKind;
  baseUrl: string;
  needsKey: boolean;
  keyUrl?: string;
  keyLabel?: string;
  models: ModelDef[];
  supportsImages: boolean;
  supportsModels: boolean;
  hue: string;
  glyph: string;
}

export interface ModelDef {
  id: string;
  label: string;
  price?: [number, number];
  ctx?: string;
  tags?: string[];
}

export interface Attachment {
  id: string;
  name: string;
  mime: string;
  dataUrl: string;
  size: number;
}

export interface MsgStats {
  ms: number;
  chars: number;
  tokens: number;
  tps: number;
  ttft?: number;
  costIn?: number;
  costOut?: number;
}

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  createdAt: number;
  hidden?: boolean;
  model?: string;
  attachments?: Attachment[];
  stats?: MsgStats;
  error?: string;
  streaming?: boolean;
  stopped?: boolean;
  request?: { url: string; body: unknown };
  /** true if this message is the student's answer to a checkpoint */
  replyTo?: string;
}

/* ---------------- memory ---------------- */
export type MemoryKind = "known" | "gap" | "misconception" | "preference" | "goal" | "term";

export interface MemoryItem {
  id: string;
  kind: MemoryKind;
  text: string;
  /** where it came from; "auto" = detected from chat, awaiting the student's review */
  source: "student" | "tutor" | "setup" | "check" | "auto";
  createdAt: number;
  /** how many times we've re-tested this */
  reviews: number;
  /** last time we re-tested it */
  lastReview?: number;
  /** settled = student explained it back correctly */
  settled?: boolean;
  /** next spaced-repetition review timestamp */
  nextReview?: number;
  intervalDays?: number;
}

export interface DueMemoryItem extends MemoryItem {
  sessionId: string;
  sessionTopic: string;
}

export interface ServerInfo {
  ok: boolean;
  mode: string;
  database: string;
  googleOAuth: boolean;
  googleClientId: string | null;
  serverProviders: string[];
}

export const MEMORY_META: Record<MemoryKind, { label: string; blurb: string; color: string }> = {
  known: {
    label: "Solid",
    blurb: "Explained it back correctly. Skip re-teaching, build on it.",
    color: "var(--ok)",
  },
  gap: {
    label: "Gap",
    blurb: "Missing or shaky foundation. Re-teach from first principles.",
    color: "var(--err)",
  },
  misconception: {
    label: "Misconception",
    blurb: "A wrong model that needs active confrontation, not restatement.",
    color: "var(--accent)",
  },
  preference: {
    label: "Preference",
    blurb: "How you like to be taught — analogies, pace, notation.",
    color: "var(--accent-2)",
  },
  goal: {
    label: "Goal",
    blurb: "What you're aiming at and by when. Sets depth and rigour.",
    color: "var(--accent-3)",
  },
  term: {
    label: "Notation",
    blurb: "Symbols and terminology your course uses. Match it exactly.",
    color: "var(--ink-3)",
  },
};

/* ---------------- practice ---------------- */
export interface Problem {
  id: string;
  text: string;
  /** 1–3, increasing difficulty */
  tier: number;
  status: "untried" | "attempted" | "solved";
  attempt: string;
  hints: string[];
  createdAt: number;
}

/* ---------------- source material ---------------- */
export interface SourceDoc {
  id: string;
  title: string;
  text: string;
  chars: number;
  addedAt: number;
}

/* ---------------- study session ---------------- */
export type SessionMode = "chat" | "understanding";

export interface Session {
  id: string;
  title: string;
  topic: string;
  level: string;
  goal: string;
  timeBudget: string;
  /** Direct answers gives plain answers; Deep concepts keeps the guided tutor flow. */
  mode: SessionMode;
  messages: ChatMessage[];
  memory: MemoryItem[];
  problems: Problem[];
  sources: SourceDoc[];
  createdAt: number;
  updatedAt: number;
  /** the concept currently being checked */
  focus?: string;
  /** setup finished */
  started: boolean;
}

export type BuiltinThemeId =
  | "doraemon"
  | "atelier"
  | "sage"
  | "nordic"
  | "sakura"
  | "solar"
  | "midnight"
  | "blueprint"
  | "blackboard"
  | "espresso"
  | "obsidian";

export type ThemeId = BuiltinThemeId | (string & {});

export type FontPreset = "editorial" | "modern" | "academic" | "mono";
export type SurfaceStyle = "plain" | "grain" | "dots" | "grid" | "ruled";
export type ContentWidth = "narrow" | "standard" | "wide";
export type RadiusStyle = "sharp" | "balanced" | "soft";

export interface CustomThemePreset {
  id: string;
  name: string;
  dark: boolean;
  paper: string;
  rail: string;
  ink: string;
  accent: string;
  accent2: string;
}

export interface AppearanceSettings {
  font: FontPreset;
  fontSize: number;
  surface: SurfaceStyle;
  width: ContentWidth;
  radius: RadiusStyle;
  catEnabled: boolean;
  catSize: "small" | "normal" | "large";
  accentOverride: string;
  accent2Override: string;
  paperOverride: string;
  railOverride: string;
  inkOverride: string;
  savedThemes: CustomThemePreset[];
}

export interface Settings {
  /** One-time visual-default migration; does not change credentials or studies. */
  experienceVersion?: number;
  providerId: string;
  models: Record<string, string>;
  temperature: number;
  topP: number;
  maxTokens: number;
  stream: boolean;
  theme: ThemeId;
  appearance: AppearanceSettings;
  customBaseUrl: string;
  customModel: string;
  strictCheckpoint: boolean;
  showFigures: boolean;
}

export interface Toast {
  id: string;
  kind: "ok" | "err" | "info";
  text: string;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
