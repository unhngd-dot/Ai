export type StudyMode = "chat" | "understanding";

export type DoraemonMood =
  | "sitting"
  | "waving"
  | "thinking"
  | "writing"
  | "celebrate"
  | "sleepy";

export type MemoryKind =
  | "known"
  | "gap"
  | "misconception"
  | "preference"
  | "goal"
  | "term";

export type ThemeId =
  | "doraemon-sky"
  | "nobita-warm"
  | "anywhere-rose"
  | "starlight-dark";

export interface AttachmentItem {
  id: string;
  name: string;
  mime: string;
  dataUrl?: string;
  textExcerpt?: string;
  size: number;
}

export interface MsgStats {
  ms: number;
  tokens: number;
  mode?: StudyMode;
  provider?: string;
}

export interface ChatMessage {
  id: string;
  studyId: string;
  role: "user" | "assistant" | "system";
  content: string;
  model: string;
  attachments: AttachmentItem[];
  stats: MsgStats | null;
  createdAt: string;
  streaming?: boolean;
  error?: string;
  /** The app was closed mid-answer; the text above is what had arrived. */
  interrupted?: boolean;
}

export interface SourceDocument {
  id: string;
  studyId: string;
  title: string;
  content: string;
  charCount: number;
  createdAt: string;
}

export interface MemoryItem {
  id: string;
  studyId: string | null;
  kind: MemoryKind;
  text: string;
  source: "student" | "tutor" | "auto";
  settled: boolean;
  reviews: number;
  nextReviewAt: string;
  createdAt: string;
}

export interface StudySummary {
  id: string;
  title: string;
  topic: string;
  mode: StudyMode;
  level: string;
  goal: string;
  pinned: boolean;
  messageCount: number;
  sourceCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudyDetail extends StudySummary {
  messages: ChatMessage[];
  sources: SourceDocument[];
  memory: MemoryItem[];
}

export interface FetchedModelOption {
  id: string;
  label: string;
}

export interface WorkspaceSettings {
  displayName: string;
  theme: ThemeId;
  providerId: string;
  modelId: string;
  companionEnabled: boolean;
  customBaseUrl: string;
  configuredProviders: Record<string, { hasKey: boolean; masked?: string; fromEnv?: boolean }>;
  fetchedModels: Record<string, FetchedModelOption[]>;
}

export const MEMORY_KIND_META: Record<
  MemoryKind,
  { label: string; badgeBg: string; badgeText: string; dot: string; description: string }
> = {
  known: {
    label: "Solid",
    badgeBg: "rgba(16, 185, 129, 0.12)",
    badgeText: "#059669",
    dot: "#10b981",
    description: "Mastered — Doraemon builds on top of this without re-explaining.",
  },
  gap: {
    label: "To Revisit",
    badgeBg: "rgba(230, 0, 18, 0.10)",
    badgeText: "#dc2626",
    dot: "#e60012",
    description: "Shaky foundation — Doraemon unpacks this from first principles.",
  },
  misconception: {
    label: "Watch Out",
    badgeBg: "rgba(245, 158, 11, 0.14)",
    badgeText: "#d97706",
    dot: "#f59e0b",
    description: "Easy trap — Doraemon contrasts intuition vs formal truth.",
  },
  term: {
    label: "Notation",
    badgeBg: "rgba(0, 159, 232, 0.12)",
    badgeText: "#0284c7",
    dot: "#009fe8",
    description: "Course symbol or definition to match consistently.",
  },
  goal: {
    label: "Goal",
    badgeBg: "rgba(244, 114, 182, 0.14)",
    badgeText: "#db2777",
    dot: "#ec4899",
    description: "Target exam, project, or milestone shaping lesson depth.",
  },
  preference: {
    label: "Style",
    badgeBg: "rgba(99, 102, 241, 0.12)",
    badgeText: "#4f46e5",
    dot: "#6366f1",
    description: "Preferred analogies, pacing, or visual style.",
  },
};
