import { PROVIDERS } from "./providers";
import { openingInstruction } from "./prompt";
import { IS_DORAEMON_APP_PREVIEW } from "./previewMode";
import { migrateStorybookSettings } from "./storybookSettings";
import { DEFAULT_APPEARANCE } from "./themes";
import type { Session, Settings } from "./types";
import { uid } from "./types";

/**
 * Pure session/settings transforms and workspace-blob loading, extracted
 * from store.tsx so the stateful provider stays focused on orchestration
 * (sync, streaming, toasts) and these rules get unit tests.
 */

export const WORKSPACE_KEY = "first-principles-v1";

export const DEFAULT_SETTINGS: Settings = {
  experienceVersion: 1,
  providerId: "openai",
  models: {
    openai: "gpt-5.2",
    anthropic: "claude-sonnet-5-5",
    gemini: "gemini-2.5-flash",
    groq: "openai/gpt-oss-120b",
    openrouter: "google/gemini-2.5-flash",
    deepseek: "deepseek-chat",
    mistral: "mistral-small-latest",
    ollama: "llama3.2",
    custom: "custom-model",
  },
  temperature: 0.6,
  topP: 1,
  maxTokens: 8192,
  stream: true,
  theme: "doraemon",
  appearance: { ...DEFAULT_APPEARANCE },
  customBaseUrl: "http://localhost:1234/v1",
  customModel: "local-model",
  strictCheckpoint: true,
  showFigures: true,
};

export function normalizeSettings(input: Partial<Settings> | undefined): Settings {
  input = migrateStorybookSettings(input);
  const merged: Settings = {
    ...DEFAULT_SETTINGS,
    ...(input ?? {}),
    models: { ...DEFAULT_SETTINGS.models, ...(input?.models ?? {}) },
    appearance: { ...DEFAULT_APPEARANCE, ...(input?.appearance ?? {}) },
  };

  if (merged.providerId === "demo" || !PROVIDERS.some((p) => p.id === merged.providerId)) {
    merged.providerId = PROVIDERS[0].id;
  }
  const provider = PROVIDERS.find((p) => p.id === merged.providerId) ?? PROVIDERS[0];
  merged.models = { ...merged.models };
  delete merged.models.demo;
  if (!merged.models[provider.id]) merged.models[provider.id] = provider.models[0].id;
  return merged;
}

export function blankSession(title = "Untitled study"): Session {
  const now = Date.now();
  return {
    id: uid(),
    title,
    topic: "",
    level: "",
    goal: "",
    timeBudget: "",
    mode: "chat",
    messages: [],
    memory: [],
    problems: [],
    sources: [],
    createdAt: now,
    updatedAt: now,
    started: false,
  };
}

export function hideSetupInstruction(session: Session): Session {
  const expected = openingInstruction(session);
  let firstUserMessage = true;
  return {
    ...session,
    messages: session.messages.map((message) => {
      if (message.role !== "user") return message;
      const isOpening = message.content === expected || (firstUserMessage && message.content.startsWith("Help me understand **"));
      firstUserMessage = false;
      return isOpening ? { ...message, hidden: true } : message;
    }),
  };
}

export function normalizeStoredSession(session: Session): Session {
  const normalized = {
    ...session,
    // Older saved exam sessions become the Direct answers flow.
    mode: session.mode === "understanding" ? "understanding" : "chat",
  } as Session & { examStyle?: unknown };
  delete normalized.examStyle;
  return normalized;
}

export interface StoredWorkspace {
  sessions: Session[];
  activeId: string;
  settings: Settings;
}

/**
 * Reads the localStorage workspace backup (sessions/settings only — API
 * keys never live here; see keyVault.ts). Returns null in the scripted
 * app preview, which must never read a real workspace.
 */
export function loadWorkspace(): StoredWorkspace | null {
  if (IS_DORAEMON_APP_PREVIEW) return null;
  try {
    const r = localStorage.getItem(WORKSPACE_KEY);
    if (!r) return null;
    const p = JSON.parse(r);
    if (!p?.sessions?.length) return null;
    return {
      sessions: p.sessions.map(normalizeStoredSession),
      activeId: typeof p.activeId === "string" ? p.activeId : "",
      settings: p.settings ?? undefined,
    };
  } catch {
    return null;
  }
}

/** Deep-copies a session with fresh ids everywhere (local duplicate). */
export function duplicateSessionData(src: Session): Session {
  return {
    ...src,
    id: uid(),
    title: src.title + " (copy)",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: src.messages.map((m) => ({ ...m, id: uid(), streaming: false })),
    memory: src.memory.map((m) => ({ ...m, id: uid() })),
    problems: src.problems.map((pr) => ({ ...pr, id: uid() })),
    sources: src.sources.map((d) => ({ ...d, id: uid() })),
  };
}
