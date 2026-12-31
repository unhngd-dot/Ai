import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { generateImageDirect, streamChat, type GeneratedVisual } from "./api";
import { useAuth } from "./auth";
import { backendApi, extractPdfInBrowser } from "./backend";
import { checkpointOf } from "./extract";
import { PROVIDERS, providerById } from "./providers";
import { buildSystemPrompt, openingInstruction } from "./prompt";
import { applyThemeToDom, DEFAULT_APPEARANCE } from "./themes";
import type {
  AppearanceSettings,
  Attachment,
  ChatMessage,
  DueMemoryItem,
  MemoryItem,
  MemoryKind,
  Problem,
  Session,
  Settings,
  SourceDoc,
  Toast,
} from "./types";
import { uid } from "./types";

import { migrateStorybookSettings } from "./storybookSettings";
import { IS_DORAEMON_APP_PREVIEW } from "./previewMode";

const KEY = "first-principles-v1";

const DEFAULT_SETTINGS: Settings = {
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

function normalizeSettings(input: Partial<Settings> | undefined): Settings {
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

function hideSetupInstruction(session: Session): Session {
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

function normalizeStoredSession(session: Session): Session {
  const normalized = {
    ...session,
    // Older saved exam sessions become the Direct answers flow.
    mode: session.mode === "understanding" ? "understanding" : "chat",
  } as Session & { examStyle?: unknown };
  delete normalized.examStyle;
  return normalized;
}

function load(): { sessions: Session[]; activeId: string; settings: Settings; keys: Record<string, string> } | null {
  if (IS_DORAEMON_APP_PREVIEW) return null;
  try {
    const r = localStorage.getItem(KEY);
    if (!r) return null;
    const p = JSON.parse(r);
    if (!p?.sessions?.length) return null;
    return { ...p, sessions: p.sessions.map(normalizeStoredSession) };
  } catch {
    return null;
  }
}

interface Store {
  sessions: Session[];
  session: Session;
  settings: Settings;
  keys: Record<string, string>;
  toasts: Toast[];
  busy: boolean;
  model: string;
  providerName: string;
  awaiting: string | null;
  awaitingId: string | null;
  dueCount: number;
  dueItems: DueMemoryItem[];

  send: (text: string, attachments?: Attachment[], replyTo?: string) => void;
  regenerate: () => void;
  stop: () => void;
  deleteMessage: (id: string) => void;
  editMessage: (id: string, text: string) => void;
  openSession: (initial?: Partial<Session>) => void;
  closeSession: () => void;

  addSession: (title?: string) => void;
  selectSession: (id: string) => void;
  deleteSession: (id: string) => void;
  renameSession: (id: string, title: string) => Promise<void>;
  duplicateSession: (id: string) => void;

  patch: (p: Partial<Session>) => void;
  addMemory: (kind: MemoryKind, text: string, source?: MemoryItem["source"]) => void;
  updateMemory: (id: string, p: Partial<MemoryItem>) => void;
  deleteMemory: (id: string) => void;
  reviewMemory: (id: string, ok: boolean) => void;
  refreshDue: () => Promise<void>;
  recallAsk: () => void;
  clearMemory: () => void;

  addProblems: (items: { text: string; tier: number }[]) => void;
  addProblem: (text: string, tier?: number) => void;
  updateProblem: (id: string, p: Partial<Problem>) => void;
  deleteProblem: (id: string) => void;
  submitAttempt: (id: string) => void;
  askHint: (id: string) => void;

  addSource: (title: string, text: string) => void;
  uploadSourceFile: (file: File, title?: string) => Promise<void>;
  deleteSource: (id: string) => void;
  generateImage: (prompt: string, appendToThread?: boolean) => Promise<GeneratedVisual>;
  dismissCheckpoint: () => void;

  setSettings: (p: Partial<Settings>) => void;
  setAppearance: (p: Partial<AppearanceSettings>) => void;
  resetAppearance: () => void;
  setKey: (pid: string, k: string) => void;
  saveVaultKey: (pid: string, k: string) => Promise<void>;
  setModel: (m: string) => void;
  toast: (kind: Toast["kind"], text: string) => void;
  dismissToast: (id: string) => void;
  wipe: () => void;
}

const Ctx = createContext<Store | null>(null);

export const useStore = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore outside provider");
  return v;
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const boot = useMemo(load, []);
  const [sessions, setSessions] = useState<Session[]>(() => boot?.sessions ?? [blankSession()]);
  const [activeId, setActiveId] = useState<string>(() => boot?.activeId ?? "");
  const [settings, setSettingsState] = useState<Settings>(() => normalizeSettings(boot?.settings));
  const [keys, setKeys] = useState<Record<string, string>>(() => boot?.keys ?? {});
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [busy, setBusy] = useState(false);
  const [dueCount, setDueCount] = useState(0);
  const [dueItems, setDueItems] = useState<DueMemoryItem[]>([]);
  const [dismissedCheckId, setDismissedCheckId] = useState<string | null>(null);

  const session = sessions.find((s) => s.id === activeId) ?? sessions[0];

  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const keysRef = useRef(keys);
  keysRef.current = keys;
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const authRef = useRef(auth);
  authRef.current = auth;

  useEffect(() => {
    if (!sessions.some((s) => s.id === activeId) && sessions[0]) setActiveId(sessions[0].id);
  }, [sessions, activeId]);

  useEffect(() => {
    applyThemeToDom(settings.theme, settings.appearance);
  }, [settings.theme, settings.appearance]);

  // The app preview stays in memory and never reads or overwrites a real workspace.
  // Persist browser backup (when not exclusively server-backed, still kept locally as cache)
  useEffect(() => {
    if (IS_DORAEMON_APP_PREVIEW) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify({ sessions: sessions.slice(0, 40), activeId, settings, keys }));
      } catch {
        /* quota */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [sessions, activeId, settings, keys]);

  // Hydrate workspace from SQLite server whenever auth logs in or refreshes
  useEffect(() => {
    return auth.onHydrateFromServer((payload) => {
      if (payload.sessions?.length) {
        setSessions(payload.sessions.map((session) => hideSetupInstruction(normalizeStoredSession(session))));
        if (!payload.sessions.some((x) => x.id === activeIdRef.current)) {
          setActiveId(payload.sessions[0].id);
        }
      }
      if (payload.user?.settings && Object.keys(payload.user.settings).length) {
        setSettingsState((prev) =>
          normalizeSettings({
            ...prev,
            ...payload.user.settings,
            appearance: { ...prev.appearance, ...(payload.user.settings.appearance ?? {}) },
          }),
        );
      }
      setDueCount(payload.dueCount ?? 0);
    });
  }, [auth]);

  const toast = useCallback((kind: Toast["kind"], text: string) => {
    const id = uid();
    setToasts((t) => [...t.slice(-3), { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);

  const replaceSession = useCallback((updated: Session) => {
    const normalized = hideSetupInstruction(normalizeStoredSession(updated));
    setSessions((prev) => prev.map((s) => (s.id === normalized.id ? normalized : s)));
  }, []);

  const refreshDue = useCallback(async () => {
    const a = authRef.current;
    if (a.fullstackActive) {
      try {
        const res = await backendApi.dueMemories(a.serverUrl);
        setDueItems(res.items);
        setDueCount(res.items.length);
      } catch {
        /* ignore */
      }
      return;
    }
    const now = Date.now();
    const out: DueMemoryItem[] = [];
    for (const s of sessionsRef.current) {
      for (const m of s.memory) {
        if (!m.settled || (m.nextReview && m.nextReview <= now)) {
          out.push({ ...m, sessionId: s.id, sessionTopic: s.topic || s.title });
        }
      }
    }
    setDueItems(out);
    setDueCount(out.length);
  }, []);

  useEffect(() => {
    void refreshDue();
  }, [sessions.length, auth.fullstackActive, refreshDue]);

  const patch = useCallback(
    (p: Partial<Session>) => {
      const sid = activeIdRef.current;
      setSessions((prev) => prev.map((s) => (s.id === sid ? { ...s, ...p, updatedAt: Date.now() } : s)));
      const a = authRef.current;
      if (a.fullstackActive) {
        void backendApi.patchSession(a.serverUrl, sid, p).catch(() => {});
      }
    },
    [],
  );

  const settingsTimer = useRef<number | null>(null);
  const syncSettings = useCallback((next: Settings) => {
    const a = authRef.current;
    if (!a.fullstackActive) return;
    if (settingsTimer.current) clearTimeout(settingsTimer.current);
    settingsTimer.current = window.setTimeout(() => {
      void backendApi.saveSettings(a.serverUrl, next).catch(() => {});
    }, 500);
  }, []);

  const setSettings = useCallback(
    (p: Partial<Settings>) =>
      setSettingsState((s) => {
        const next = normalizeSettings({
          ...s,
          ...p,
          appearance: p.appearance ? { ...DEFAULT_APPEARANCE, ...s.appearance, ...p.appearance } : s.appearance,
        });
        syncSettings(next);
        return next;
      }),
    [syncSettings],
  );

  const setAppearance = useCallback(
    (p: Partial<AppearanceSettings>) =>
      setSettingsState((s) => {
        const next: Settings = { ...s, appearance: { ...DEFAULT_APPEARANCE, ...s.appearance, ...p } };
        syncSettings(next);
        return next;
      }),
    [syncSettings],
  );

  const resetAppearance = useCallback(() => {
    setSettingsState((s) => {
      const next: Settings = {
        ...s,
        theme: "doraemon",
        appearance: { ...DEFAULT_APPEARANCE, savedThemes: s.appearance?.savedThemes ?? [] },
      };
      syncSettings(next);
      return next;
    });
  }, [syncSettings]);

  const setKey = useCallback((pid: string, k: string) => setKeys((x) => ({ ...x, [pid]: k })), []);

  const saveVaultKey = useCallback(
    async (pid: string, k: string) => {
      const a = authRef.current;
      setKeys((x) => ({ ...x, [pid]: k }));
      if (!a.fullstackActive) {
        toast("ok", "Key saved in this browser.");
        return;
      }
      const res = await backendApi.saveKey(a.serverUrl, pid, k);
      a.setKeyStatus(pid, res.status);
      toast("ok", res.status ? "Key encrypted and saved on the server." : "Key removed from server vault.");
    },
    [toast],
  );

  const setModel = useCallback(
    (m: string) =>
      setSettingsState((s) => {
        const next = { ...s, models: { ...s.models, [s.providerId]: m } };
        syncSettings(next);
        return next;
      }),
    [syncSettings],
  );

  /* ---------------- memory ---------------- */
  const addMemory = useCallback(
    (kind: MemoryKind, text: string, source: MemoryItem["source"] = "student") => {
      const t = text.trim();
      if (!t) return;
      const sid = activeIdRef.current;
      const a = authRef.current;
      if (a.fullstackActive) {
        void backendApi
          .addMemory(a.serverUrl, sid, kind, t, source)
          .then((res) => {
            replaceSession(res.session);
            void refreshDue();
          })
          .catch((e) => toast("err", String(e?.message || e)));
        return;
      }
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== sid) return s;
          if (s.memory.some((m) => m.kind === kind && m.text.toLowerCase() === t.toLowerCase())) return s;
          return {
            ...s,
            updatedAt: Date.now(),
            memory: [{ id: uid(), kind, text: t, source, createdAt: Date.now(), reviews: 0 }, ...s.memory],
          };
        }),
      );
    },
    [replaceSession, refreshDue, toast],
  );

  const updateMemory = useCallback(
    (id: string, p: Partial<MemoryItem>) => {
      const a = authRef.current;
      if (a.fullstackActive) {
        void backendApi
          .updateMemory(a.serverUrl, id, p)
          .then((res) => {
            replaceSession(res.session);
            void refreshDue();
          })
          .catch((e) => toast("err", String(e?.message || e)));
        return;
      }
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeIdRef.current ? { ...s, memory: s.memory.map((m) => (m.id === id ? { ...m, ...p } : m)) } : s,
        ),
      );
    },
    [replaceSession, refreshDue, toast],
  );

  const deleteMemory = useCallback(
    (id: string) => {
      const a = authRef.current;
      if (a.fullstackActive) {
        void backendApi
          .deleteMemory(a.serverUrl, id)
          .then((res) => {
            replaceSession(res.session);
            void refreshDue();
          })
          .catch((e) => toast("err", String(e?.message || e)));
        return;
      }
      setSessions((prev) =>
        prev.map((s) => (s.id === activeIdRef.current ? { ...s, memory: s.memory.filter((m) => m.id !== id) } : s)),
      );
    },
    [replaceSession, refreshDue, toast],
  );

  const reviewMemory = useCallback(
    (id: string, ok: boolean) => {
      const a = authRef.current;
      if (a.fullstackActive) {
        void backendApi
          .reviewMemory(a.serverUrl, id, ok)
          .then((res) => {
            replaceSession(res.session);
            setDueCount(res.dueCount);
            void refreshDue();
          })
          .catch((e) => toast("err", String(e?.message || e)));
        return;
      }
      const now = Date.now();
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeIdRef.current
            ? {
                ...s,
                memory: s.memory.map((m) => {
                  if (m.id !== id) return m;
                  const days = ok ? (m.reviews === 0 ? 1 : m.reviews === 1 ? 4 : Math.round((m.intervalDays ?? 1) * 2.5)) : 0.5;
                  return {
                    ...m,
                    reviews: m.reviews + 1,
                    lastReview: now,
                    intervalDays: days,
                    nextReview: now + days * 86400_000,
                    settled: ok,
                    kind: ok ? ("known" as MemoryKind) : m.kind,
                  };
                }),
              }
            : s,
        ),
      );
    },
    [replaceSession, refreshDue, toast],
  );

  const clearMemory = useCallback(() => {
    const sid = activeIdRef.current;
    const a = authRef.current;
    if (a.fullstackActive) {
      void backendApi
        .clearMemory(a.serverUrl, sid)
        .then((res) => {
          replaceSession(res.session);
          void refreshDue();
        })
        .catch(() => {});
      return;
    }
    setSessions((prev) => prev.map((s) => (s.id === sid ? { ...s, memory: [] } : s)));
  }, [replaceSession, refreshDue]);

  const recallAsk = useCallback(() => {
    const s = sessionsRef.current.find((x) => x.id === activeIdRef.current);
    if (!s) return;
    const gaps = s.memory.filter((m) => m.kind === "gap" || m.kind === "misconception" || m.kind === "term");
    if (!gaps.length) return toast("info", "Nothing logged as shaky yet — the list builds up as you answer checks.");
    const list = gaps.map((m) => `- ${m.text}`).join("\n");
    sendRef.current(
      `Revisit check. Here are the things I've logged as shaky during this session:\n\n${list}\n\nTest me on them without help — one at a time, don't tell me which method to use, and don't re-teach until I've tried. Then tell me honestly which ones I actually understand.`,
    );
  }, [toast]);

  /* ---------------- practice ---------------- */
  const addProblems = useCallback(
    (items: { text: string; tier: number }[]) => {
      if (!items.length) return toast("info", "No numbered problem list found in that reply.");
      const sid = activeIdRef.current;
      const a = authRef.current;
      if (a.fullstackActive) {
        void backendApi
          .addProblems(a.serverUrl, sid, items)
          .then((res) => {
            replaceSession(res.session);
            toast("ok", `Added ${items.length} problem${items.length > 1 ? "s" : ""} to the board`);
          })
          .catch((e) => toast("err", String(e?.message || e)));
        return;
      }
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== sid) return s;
          const have = new Set(s.problems.map((p) => p.text));
          const fresh = items
            .filter((i) => !have.has(i.text))
            .map<Problem>((i) => ({ id: uid(), text: i.text, tier: i.tier, status: "untried", attempt: "", hints: [], createdAt: Date.now() }));
          return { ...s, problems: [...s.problems, ...fresh], updatedAt: Date.now() };
        }),
      );
      toast("ok", `Added ${items.length} problem${items.length > 1 ? "s" : ""} to the board`);
    },
    [replaceSession, toast],
  );

  const addProblem = useCallback((text: string, tier = 1) => addProblems([{ text, tier }]), [addProblems]);

  const probTimers = useRef<Record<string, number>>({});
  const updateProblem = useCallback(
    (id: string, p: Partial<Problem>) => {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeIdRef.current ? { ...s, problems: s.problems.map((x) => (x.id === id ? { ...x, ...p } : x)) } : s,
        ),
      );
      const a = authRef.current;
      if (a.fullstackActive) {
        if (probTimers.current[id]) clearTimeout(probTimers.current[id]);
        probTimers.current[id] = window.setTimeout(() => {
          void backendApi.updateProblem(a.serverUrl, id, p).catch(() => {});
        }, 350);
      }
    },
    [],
  );

  const deleteProblem = useCallback(
    (id: string) => {
      const a = authRef.current;
      if (a.fullstackActive) {
        void backendApi.deleteProblem(a.serverUrl, id).then((res) => replaceSession(res.session)).catch(() => {});
        return;
      }
      setSessions((prev) =>
        prev.map((s) => (s.id === activeIdRef.current ? { ...s, problems: s.problems.filter((x) => x.id !== id) } : s)),
      );
    },
    [replaceSession],
  );

  const submitAttempt = useCallback(
    (id: string) => {
      const s = sessionsRef.current.find((x) => x.id === activeIdRef.current);
      const p = s?.problems.find((x) => x.id === id);
      if (!p || !p.attempt.trim()) return toast("err", "Write your attempt first.");
      updateProblem(id, { status: "attempted" });
      sendRef.current(
        `Practice problem (difficulty ${p.tier}/3):\n\n${p.text}\n\nMy attempt:\n\n${p.attempt.trim()}\n\nJudge my reasoning, not just the answer. If I'm wrong, guide me with one question rather than handing me the fix. If it's right, give me a harder variant.`,
      );
    },
    [toast, updateProblem],
  );

  const askHint = useCallback((id: string) => {
    const s = sessionsRef.current.find((x) => x.id === activeIdRef.current);
    const p = s?.problems.find((x) => x.id === id);
    if (!p) return;
    sendRef.current(
      `I'm stuck on practice problem (difficulty ${p.tier}/3):\n\n${p.text}\n\nGive me one hint only — the smallest nudge that gets me moving again. Don't solve it.`,
    );
  }, []);

  /* ---------------- sources + PDF upload ---------------- */
  const addSource = useCallback(
    (title: string, text: string) => {
      const sid = activeIdRef.current;
      const a = authRef.current;
      if (a.fullstackActive) {
        void backendApi
          .addSource(a.serverUrl, sid, title, text)
          .then((res) => {
            replaceSession(res.session);
            toast("ok", `“${title || "Source"}” saved to server as primary material`);
          })
          .catch((e) => toast("err", String(e?.message || e)));
        return;
      }
      const doc: SourceDoc = { id: uid(), title: title.trim() || "Untitled source", text, chars: text.length, addedAt: Date.now() };
      setSessions((prev) =>
        prev.map((s) => (s.id === sid ? { ...s, sources: [...s.sources, doc], updatedAt: Date.now() } : s)),
      );
      toast("ok", `“${doc.title}” attached — the tutor will treat it as the primary source`);
    },
    [replaceSession, toast],
  );

  const uploadSourceFile = useCallback(
    async (file: File, customTitle?: string) => {
      const sid = activeIdRef.current;
      const a = authRef.current;
      const title = (customTitle || file.name.replace(/\.[^.]+$/, "")).trim() || "Uploaded document";

      if (a.fullstackActive) {
        const res = await backendApi.uploadSource(a.serverUrl, sid, file, title);
        replaceSession(res.session);
        toast("ok", `Parsed “${title}” (${res.chars.toLocaleString()} chars) on server`);
        return;
      }

      const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      if (isPdf) {
        const extracted = await extractPdfInBrowser(file);
        if (!extracted.trim()) throw new Error("No selectable text found in that PDF (it may be scanned images).");
        addSource(title, extracted);
        return;
      }
      const text = await file.text();
      if (!text.trim()) throw new Error("That file is empty.");
      addSource(title, text);
    },
    [addSource, replaceSession, toast],
  );

  const deleteSource = useCallback(
    (id: string) => {
      const a = authRef.current;
      if (a.fullstackActive) {
        void backendApi.deleteSource(a.serverUrl, id).then((res) => replaceSession(res.session)).catch(() => {});
        return;
      }
      setSessions((prev) =>
        prev.map((s) => (s.id === activeIdRef.current ? { ...s, sources: s.sources.filter((d) => d.id !== id) } : s)),
      );
    },
    [replaceSession],
  );

  /* ---------------- streaming ---------------- */
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => { abort.current?.abort(); }, []);

  const stop = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
  }, []);

  const runServerStream = useCallback(
    async (
      sid: string,
      aid: string,
      opts: { action: "send" | "open" | "regenerate" | "edit"; text?: string; messageId?: string; attachments?: Attachment[]; replyTo?: string },
      sessionOverride?: Session,
    ) => {
      const st = settingsRef.current;
      const a = authRef.current;
      const p = providerById(st.providerId);
      const model = st.models[st.providerId] ?? p.models[0].id;
      const currentSession = sessionOverride ?? sessionsRef.current.find((x) => x.id === sid);
      const ctrl = new AbortController();
      abort.current = ctrl;
      setBusy(true);
      let streamBuf = "";
      let streamTimer: number | null = null;

      const write = (fn: (m: ChatMessage) => ChatMessage) =>
        setSessions((prev) =>
          prev.map((x) => (x.id === sid ? { ...x, messages: x.messages.map((m) => (m.id === aid ? fn(m) : m)) } : x)),
        );

      const flush = () => {
        streamTimer = null;
        if (!streamBuf) return;
        const c = streamBuf;
        streamBuf = "";
        write((m) => ({ ...m, content: m.content + c }));
      };
      const schedule = () => {
        if (streamTimer != null) return;
        streamTimer = window.setTimeout(flush, 45);
      };

      try {
        const { session: saved } = await backendApi.streamChat(
          a.serverUrl,
          {
            sessionId: sid,
            ...opts,
            providerId: st.providerId,
            model,
            systemPrompt: currentSession ? buildSystemPrompt(currentSession, st.strictCheckpoint, authRef.current.profile?.name) : undefined,
            key: keysRef.current[st.providerId] || undefined,
            customBaseUrl: st.customBaseUrl,
            temperature: st.temperature,
            topP: st.topP,
            maxTokens: st.maxTokens,
            stream: st.stream,
            strictCheckpoint: st.strictCheckpoint,
          },
          ctrl.signal,
          (c) => {
            streamBuf += c;
            schedule();
          },
        );
        if (streamTimer != null) {
          clearTimeout(streamTimer);
          flush();
        }
        const updated =
          opts.action === "open" && opts.text
            ? {
                ...saved,
                messages: saved.messages.map((m) =>
                  m.role === "user" && m.content === opts.text ? { ...m, hidden: true } : m,
                ),
              }
            : saved;
        replaceSession(updated);
        void refreshDue();
      } catch (e: any) {
        if (streamTimer != null) {
          clearTimeout(streamTimer);
          flush();
        }
        const aborted = e?.name === "AbortError" || ctrl.signal.aborted;
        write((m) =>
          aborted
            ? { ...m, streaming: false, stopped: true, content: m.content || "_Stopped._" }
            : { ...m, streaming: false, error: String(e?.message ?? e) },
        );
        if (!aborted) toast("err", String(e?.message ?? e).slice(0, 200));
      } finally {
        if (abort.current === ctrl) abort.current = null;
        setBusy(false);
      }
    },
    [replaceSession, refreshDue, toast],
  );

  const runBrowser = useCallback(
    async (history: ChatMessage[], sid: string, aid: string, sessionOverride?: Session) => {
      const st = settingsRef.current;
      const p = providerById(st.providerId);
      const model = IS_DORAEMON_APP_PREVIEW ? "Scripted preview" : st.models[st.providerId] ?? p.models[0].id;
      const s = sessionOverride ?? sessionsRef.current.find((x) => x.id === sid) ?? sessionsRef.current[0];
      const ctrl = new AbortController();
      abort.current = ctrl;
      setBusy(true);
      let streamBuf = "";
      let streamTimer: number | null = null;
      let ttft = 0;
      const t0 = performance.now();

      const write = (fn: (m: ChatMessage) => ChatMessage) =>
        setSessions((prev) =>
          prev.map((x) => (x.id === sid ? { ...x, messages: x.messages.map((m) => (m.id === aid ? fn(m) : m)) } : x)),
        );

      const flush = () => {
        streamTimer = null;
        if (!streamBuf) return;
        const c = streamBuf;
        streamBuf = "";
        write((m) => ({ ...m, content: m.content + c }));
      };
      const schedule = () => {
        if (streamTimer != null) return;
        streamTimer = window.setTimeout(flush, 45);
      };

      try {
        const stream = IS_DORAEMON_APP_PREVIEW ? (await import("../demo/previewReply")).streamPreviewReply : streamChat;
        const r = await stream({
          providerId: st.providerId,
          model,
          systemPrompt: buildSystemPrompt(s, st.strictCheckpoint, authRef.current.profile?.name),
          messages: history,
          temperature: st.temperature,
          topP: st.topP,
          maxTokens: st.maxTokens,
          stream: st.stream,
          keys: keysRef.current,
          customBaseUrl: st.customBaseUrl,
          session: s,
          signal: ctrl.signal,
          onDelta: (c) => {
            streamBuf += c;
            schedule();
          },
          onFirstToken: () => {
            ttft = performance.now() - t0;
          },
        });
        if (streamTimer != null) {
          clearTimeout(streamTimer);
          streamTimer = null;
        }
        streamBuf = "";
        const promptChars = history.reduce((n, m) => n + m.content.length, 0) + buildSystemPrompt(s, st.strictCheckpoint, authRef.current.profile?.name).length;
        const price = IS_DORAEMON_APP_PREVIEW ? undefined : p.models.find((x) => x.id === model)?.price;
        write((m) => ({
          ...m,
          content: r.text,
          streaming: false,
          stopped: ctrl.signal.aborted,
          model,
          request: r.request,
          stats: {
            ms: Math.round(r.ms),
            chars: r.text.length,
            tokens: r.tokens,
            tps: Math.round((r.tokens / Math.max(0.05, r.ms / 1000)) * 10) / 10,
            ttft: ttft ? Math.round(ttft) : undefined,
            costIn: price ? (promptChars / 3.8 / 1e6) * price[0] : undefined,
            costOut: price ? (r.tokens / 1e6) * price[1] : undefined,
          },
        }));
        if (s.mode === "understanding") {
          const q = checkpointOf(r.text);
          if (q)
            setSessions((prev) =>
              prev.map((x) => (x.id === sid ? { ...x, focus: q.slice(0, 220), updatedAt: Date.now() } : x)),
            );
        }
      } catch (e: any) {
        if (streamTimer != null) {
          clearTimeout(streamTimer);
          flush();
        }
        const aborted = e?.name === "AbortError" || ctrl.signal.aborted;
        write((m) =>
          aborted
            ? { ...m, streaming: false, stopped: true, content: m.content || "_Stopped._" }
            : { ...m, streaming: false, error: String(e?.message ?? e) },
        );
        if (!aborted) toast("err", String(e?.message ?? e).slice(0, 200));
      } finally {
        if (abort.current === ctrl) abort.current = null;
        setBusy(false);
        setSessions((prev) => prev.map((x) => (x.id === sid ? { ...x, updatedAt: Date.now() } : x)));
      }
    },
    [toast],
  );

  const send = useCallback(
    (text: string, attachments: Attachment[] = [], replyTo?: string) => {
      const t = text.trim();
      if ((!t && !attachments.length) || busy) return;
      const sid = activeIdRef.current;
      const s = sessionsRef.current.find((x) => x.id === sid);
      if (!s) return;

      const user: ChatMessage = {
        id: uid(),
        role: "user",
        content: t,
        createdAt: Date.now(),
        attachments: attachments.length ? attachments : undefined,
        replyTo,
      };
      const history = [...s.messages.filter((m) => !m.streaming), user];
      const aid = uid();
      const assistant: ChatMessage = {
        id: aid,
        role: "assistant",
        content: "",
        createdAt: Date.now(),
        streaming: true,
        model: settingsRef.current.models[settingsRef.current.providerId],
      };

      setSessions((prev) =>
        prev.map((x) =>
          x.id === sid ? { ...x, messages: [...history, assistant], started: true, updatedAt: Date.now() } : x,
        ),
      );

      if (authRef.current.fullstackActive) {
        void runServerStream(sid, aid, { action: "send", text: t, attachments, replyTo }, s);
        return;
      }

      const low = t.toLowerCase();
      if (/\bi'?m lost\b|\bi don'?t (get|understand)\b|\bno idea\b/.test(low))
        addMemory("gap", s.topic ? `${s.topic}: ${t.slice(0, 140)}` : t.slice(0, 140));
      else if (/\bi already know\b|\bi remember\b|\bwe covered\b/.test(low)) addMemory("known", t.slice(0, 160));
      else if (/\bmy course\b|\bmy lecturer\b|\bin lecture\b|\bthe notes say\b/.test(low))
        addMemory("term", t.slice(0, 160));

      void runBrowser(history, sid, aid);
    },
    [busy, addMemory, runBrowser, runServerStream],
  );

  const sendRef = useRef(send);
  sendRef.current = send;

  const openSession = useCallback(
    (initial?: Partial<Session>) => {
      if (busy || abort.current) return;
      const sid = activeIdRef.current;
      const base = sessionsRef.current.find((x) => x.id === sid);
      if (!base) return;
      const s: Session = initial ? { ...base, ...initial } : base;
      if (s.messages.length > 0) {
        sendRef.current("Continue with the next idea.");
        return;
      }
      const opener = openingInstruction(s);
      const aid = uid();
      const now = Date.now();
      const userMsg: ChatMessage = { id: uid(), role: "user", content: opener, createdAt: now, hidden: true };
      const assistantMsg: ChatMessage = {
        id: aid,
        role: "assistant",
        content: "",
        createdAt: now,
        streaming: true,
        model: settingsRef.current.models[settingsRef.current.providerId],
      };
      setSessions((prev) =>
        prev.map((x) =>
          x.id === sid
            ? { ...x, ...(initial || {}), started: true, messages: [userMsg, assistantMsg], updatedAt: now }
            : x,
        ),
      );
      if (authRef.current.fullstackActive) {
        const a = authRef.current;
        void (initial ? backendApi.patchSession(a.serverUrl, sid, initial).catch(() => {}) : Promise.resolve()).then(
          () => runServerStream(sid, aid, { action: "open", text: opener }, s),
        );
        return;
      }
      void runBrowser([userMsg], sid, aid, s);
    },
    [busy, runBrowser, runServerStream],
  );

  const regenerate = useCallback(() => {
    if (busy) return;
    const s = sessionsRef.current.find((x) => x.id === activeIdRef.current);
    if (!s) return;
    const msgs = [...s.messages];
    while (msgs.length && msgs[msgs.length - 1].role === "assistant") msgs.pop();
    if (!msgs.length) return;
    const aid = uid();
    setSessions((prev) =>
      prev.map((x) =>
        x.id === s.id
          ? {
              ...x,
              messages: [
                ...msgs,
                { id: aid, role: "assistant", content: "", createdAt: Date.now(), streaming: true, model: settingsRef.current.models[settingsRef.current.providerId] },
              ],
              updatedAt: Date.now(),
            }
          : x,
      ),
    );
    if (authRef.current.fullstackActive) {
      void runServerStream(s.id, aid, { action: "regenerate" }, s);
      return;
    }
    void runBrowser(msgs, s.id, aid);
  }, [busy, runBrowser, runServerStream]);

  const editMessage = useCallback(
    (id: string, text: string) => {
      if (busy) return;
      const s = sessionsRef.current.find((x) => x.id === activeIdRef.current);
      if (!s) return;
      const i = s.messages.findIndex((m) => m.id === id);
      if (i < 0) return;
      const history = s.messages.slice(0, i + 1).map((m) => (m.id === id ? { ...m, content: text } : m));
      const aid = uid();
      setSessions((prev) =>
        prev.map((x) =>
          x.id === s.id
            ? {
                ...x,
                messages: [
                  ...history,
                  { id: aid, role: "assistant", content: "", createdAt: Date.now(), streaming: true, model: settingsRef.current.models[settingsRef.current.providerId] },
                ],
                updatedAt: Date.now(),
              }
            : x,
        ),
      );
      if (authRef.current.fullstackActive) {
        void runServerStream(s.id, aid, { action: "edit", messageId: id, text }, s);
        return;
      }
      void runBrowser(history, s.id, aid);
    },
    [busy, runBrowser, runServerStream],
  );

  const deleteMessage = useCallback((id: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === activeIdRef.current ? { ...s, messages: s.messages.filter((m) => m.id !== id) } : s)),
    );
    const a = authRef.current;
    if (a.fullstackActive) void backendApi.deleteMessage(a.serverUrl, id).catch(() => {});
  }, []);

  const closeSession = useCallback(() => patch({ started: false }), [patch]);

  const addSession = useCallback((title?: string) => {
    const a = authRef.current;
    if (a.fullstackActive) {
      void backendApi
        .createSession(a.serverUrl, { title: title || "Untitled study" })
        .then((res) => {
          setSessions((prev) => [res.session, ...prev]);
          setActiveId(res.session.id);
        })
        .catch((e) => toast("err", String(e?.message || e)));
      return;
    }
    const s = blankSession(title);
    setSessions((prev) => [s, ...prev]);
    setActiveId(s.id);
  }, [toast]);

  const selectSession = useCallback((id: string) => setActiveId(id), []);

  const deleteSession = useCallback(
    (id: string) => {
      const a = authRef.current;
      if (a.fullstackActive) {
        void backendApi
          .deleteSession(a.serverUrl, id)
          .then((res) => {
            setSessions(res.sessions);
            if (!res.sessions.some((s) => s.id === activeIdRef.current) && res.sessions[0]) {
              setActiveId(res.sessions[0].id);
            }
          })
          .catch((e) => toast("err", String(e?.message || e)));
        return;
      }
      setSessions((prev) => {
        const next = prev.filter((s) => s.id !== id);
        if (!next.length) return [blankSession()];
        return next;
      });
    },
    [toast],
  );

  const renameSession = useCallback(
    async (id: string, title: string) => {
      const cleanTitle = title.trim();
      if (!cleanTitle) throw new Error("Study titles cannot be blank.");
      const next = sessionsRef.current.map((s) => (s.id === id ? { ...s, title: cleanTitle } : s));
      setSessions(next);
      let localSaveError: unknown;
      try {
        if (!IS_DORAEMON_APP_PREVIEW) localStorage.setItem(
          KEY,
          JSON.stringify({
            sessions: next.slice(0, 40),
            activeId: activeIdRef.current,
            settings: settingsRef.current,
            keys: keysRef.current,
          }),
        );
      } catch (e) {
        localSaveError = e;
      }
      const a = authRef.current;
      if (a.fullstackActive) {
        try {
          const { session: saved } = await backendApi.patchSession(a.serverUrl, id, { title: cleanTitle });
          setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, title: saved.title } : s)));
        } catch (e) {
          const message = String(e instanceof Error ? e.message : e);
          toast("err", `Title saved on this device, but server sync failed: ${message}`);
          throw e;
        }
      }
      if (localSaveError) throw new Error(`Could not save this title on the device: ${String(localSaveError)}`);
    },
    [toast],
  );

  const duplicateSession = useCallback(
    (id: string) => {
      const a = authRef.current;
      if (a.fullstackActive) {
        void backendApi
          .duplicateSession(a.serverUrl, id)
          .then((res) => {
            setSessions((prev) => [res.session, ...prev]);
            setActiveId(res.session.id);
          })
          .catch((e) => toast("err", String(e?.message || e)));
        return;
      }
      const src = sessionsRef.current.find((s) => s.id === id);
      if (!src) return;
      const copy: Session = {
        ...src,
        id: uid(),
        title: src.title + " (copy)",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: src.messages.map((m) => ({ ...m, id: uid(), streaming: false })),
        memory: src.memory.map((m) => ({ ...m, id: uid() })),
        problems: src.problems.map((p) => ({ ...p, id: uid() })),
        sources: src.sources.map((d) => ({ ...d, id: uid() })),
      };
      setSessions((prev) => [copy, ...prev]);
      setActiveId(copy.id);
    },
    [toast],
  );

  const generateImage = useCallback(
    async (prompt: string, appendToThread = false): Promise<GeneratedVisual> => {
      if (IS_DORAEMON_APP_PREVIEW) throw new Error("Image generation is off in the local preview. No provider requests are sent.");
      const st = settingsRef.current;
      const a = authRef.current;
      const sid = activeIdRef.current;
      const modelNow = st.models[st.providerId] ?? providerById(st.providerId).models[0].id;
      setBusy(true);
      try {
        if (a.fullstackActive) {
          const res = await backendApi.generateImage(a.serverUrl, {
            prompt,
            providerId: st.providerId,
            model: modelNow,
            key: keysRef.current[st.providerId] || undefined,
            customBaseUrl: st.customBaseUrl,
            sessionId: appendToThread ? sid : undefined,
          });
          if (appendToThread && res.session) replaceSession(res.session);
          return { kind: res.kind, dataUrl: res.dataUrl, svg: res.svg, model: res.model };
        }
        const visual = await generateImageDirect({
          providerId: st.providerId,
          model: modelNow,
          keys: keysRef.current,
          customBaseUrl: st.customBaseUrl,
          prompt,
        });
        if (appendToThread) {
          const now = Date.now();
          const uMsg: ChatMessage = { id: uid(), role: "user", content: `Illustrate: ${prompt}`, createdAt: now };
          const aMsg: ChatMessage = {
            id: uid(),
            role: "assistant",
            content:
              visual.kind === "svg" && visual.svg
                ? `Here is an illustration for **${prompt}**:\n\n\`\`\`svg\n${visual.svg}\n\`\`\``
                : `Here is an illustration for **${prompt}**:\n\n![${prompt.replace(/[\[\]]/g, "")}](${visual.dataUrl})`,
            createdAt: now + 1,
            model: visual.model,
          };
          setSessions((prev) =>
            prev.map((x) =>
              x.id === sid ? { ...x, started: true, messages: [...x.messages, uMsg, aMsg], updatedAt: now } : x,
            ),
          );
        }
        return visual;
      } finally {
        setBusy(false);
      }
    },
    [replaceSession],
  );

  const wipe = useCallback(() => {
    if (!IS_DORAEMON_APP_PREVIEW) localStorage.removeItem(KEY);
    const s = blankSession();
    setSessions([s]);
    setActiveId(s.id);
    setKeys({});
    setSettingsState({ ...DEFAULT_SETTINGS });
  }, []);

  const model = settings.models[settings.providerId] ?? providerById(settings.providerId).models[0].id;
  const msgs = session?.messages ?? [];
  const lastMsg = msgs[msgs.length - 1];
  const lastAssistant = lastMsg?.role === "assistant" && lastMsg.id !== dismissedCheckId ? lastMsg : undefined;
  const awaiting = session?.mode === "understanding" && !busy && lastAssistant?.content ? checkpointOf(lastAssistant.content) : null;

  const dismissCheckpoint = useCallback(() => {
    if (lastMsg?.id) setDismissedCheckId(lastMsg.id);
  }, [lastMsg?.id]);

  const value: Store = {
    sessions,
    session: session ?? sessions[0],
    settings,
    keys,
    toasts,
    busy,
    model,
    providerName: IS_DORAEMON_APP_PREVIEW ? "Local sample · no API" : providerById(settings.providerId).name,
    awaiting: awaiting ?? null,
    awaitingId: awaiting ? lastAssistant?.id ?? null : null,
    dueCount,
    dueItems,
    send,
    regenerate,
    stop,
    deleteMessage,
    editMessage,
    openSession,
    closeSession,
    addSession,
    selectSession,
    deleteSession,
    renameSession,
    duplicateSession,
    patch,
    addMemory,
    updateMemory,
    deleteMemory,
    reviewMemory,
    refreshDue,
    recallAsk,
    clearMemory,
    addProblems,
    addProblem,
    updateProblem,
    deleteProblem,
    submitAttempt,
    askHint,
    addSource,
    uploadSourceFile,
    deleteSource,
    generateImage,
    dismissCheckpoint,
    setSettings,
    setAppearance,
    resetAppearance,
    setKey,
    saveVaultKey,
    setModel,
    toast,
    dismissToast: (id: string) => setToasts((t) => t.filter((x) => x.id !== id)),
    wipe,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const estTokens = (s: string) => Math.max(1, Math.round(s.length / 3.8));
