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
import { streamChat } from "./api";
import { providerById } from "./providers";
import { checkpointOf } from "./extract";
import { buildSystemPrompt, openingInstruction, REHEARSAL_OPENING } from "./prompt";
import type {
  Attachment,
  ChatMessage,
  MemoryItem,
  MemoryKind,
  Problem,
  Session,
  Settings,
  SourceDoc,
  Toast,
} from "./types";
import { uid } from "./types";

const KEY = "first-principles-v1";

const DEFAULT_SETTINGS: Settings = {
  providerId: "demo",
  models: {
    demo: "rehearsal-full",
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
  theme: "paper",
  demoSpeed: 1,
  customBaseUrl: "http://localhost:1234/v1",
  customModel: "local-model",
  strictCheckpoint: true,
  showFigures: true,
};

export function blankSession(title = "Untitled study"): Session {
  const now = Date.now();
  return {
    id: uid(),
    title,
    topic: "",
    level: "",
    goal: "",
    timeBudget: "",
    mode: "understanding",
    messages: [],
    memory: [],
    problems: [],
    sources: [],
    createdAt: now,
    updatedAt: now,
    started: false,
  };
}

function load(): { sessions: Session[]; activeId: string; settings: Settings; keys: Record<string, string> } | null {
  try {
    const r = localStorage.getItem(KEY);
    if (!r) return null;
    const p = JSON.parse(r);
    if (!p?.sessions?.length) return null;
    return p;
  } catch {
    return null;
  }
}

/* ============================================================
   store
   ============================================================ */

interface Store {
  sessions: Session[];
  session: Session;
  settings: Settings;
  keys: Record<string, string>;
  toasts: Toast[];
  busy: boolean;
  model: string;
  providerName: string;
  rehearsal: boolean;
  /** question currently waiting on the student, if any */
  awaiting: string | null;
  awaitingId: string | null;

  send: (text: string, attachments?: Attachment[], replyTo?: string) => void;
  regenerate: () => void;
  stop: () => void;
  deleteMessage: (id: string) => void;
  editMessage: (id: string, text: string) => void;
  openSession: () => void;
  closeSession: () => void;

  addSession: (title?: string) => void;
  selectSession: (id: string) => void;
  deleteSession: (id: string) => void;
  renameSession: (id: string, title: string) => void;
  duplicateSession: (id: string) => void;

  patch: (p: Partial<Session>) => void;
  addMemory: (kind: MemoryKind, text: string, source?: MemoryItem["source"]) => void;
  updateMemory: (id: string, p: Partial<MemoryItem>) => void;
  deleteMemory: (id: string) => void;
  reviewMemory: (id: string, ok: boolean) => void;
  recallAsk: () => void;
  clearMemory: () => void;

  addProblems: (items: { text: string; tier: number }[]) => void;
  addProblem: (text: string, tier?: number) => void;
  updateProblem: (id: string, p: Partial<Problem>) => void;
  deleteProblem: (id: string) => void;
  submitAttempt: (id: string) => void;
  askHint: (id: string) => void;

  addSource: (title: string, text: string) => void;
  deleteSource: (id: string) => void;

  setSettings: (p: Partial<Settings>) => void;
  setKey: (pid: string, k: string) => void;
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
  const boot = useMemo(load, []);
  const [sessions, setSessions] = useState<Session[]>(() => boot?.sessions ?? [blankSession()]);
  const [activeId, setActiveId] = useState<string>(() => boot?.activeId ?? "");
  const [settings, setSettingsState] = useState<Settings>(() => ({ ...DEFAULT_SETTINGS, ...(boot?.settings ?? {}) }));
  const [keys, setKeys] = useState<Record<string, string>>(() => boot?.keys ?? {});
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [busy, setBusy] = useState(false);

  const session = sessions.find((s) => s.id === activeId) ?? sessions[0];

  useEffect(() => {
    if (!sessions.some((s) => s.id === activeId) && sessions[0]) setActiveId(sessions[0].id);
  }, [sessions, activeId]);

  useEffect(() => {
    document.documentElement.classList.toggle("night", settings.theme === "night");
  }, [settings.theme]);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify({ sessions: sessions.slice(0, 40), activeId, settings, keys }));
      } catch {
        /* quota */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [sessions, activeId, settings, keys]);

  const toast = useCallback((kind: Toast["kind"], text: string) => {
    const id = uid();
    setToasts((t) => [...t.slice(-3), { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);

  const patch = useCallback(
    (p: Partial<Session>) =>
      setSessions((prev) => prev.map((s) => (s.id === activeIdRef.current ? { ...s, ...p, updatedAt: Date.now() } : s))),
    [],
  );

  const setSettings = useCallback((p: Partial<Settings>) => setSettingsState((s) => ({ ...s, ...p })), []);
  const setKey = useCallback((pid: string, k: string) => setKeys((x) => ({ ...x, [pid]: k })), []);
  const setModel = useCallback(
    (m: string) => setSettingsState((s) => ({ ...s, models: { ...s.models, [s.providerId]: m } })),
    [],
  );

  /* ---------------- memory ---------------- */
  const addMemory = useCallback(
    (kind: MemoryKind, text: string, source: MemoryItem["source"] = "student") => {
      const t = text.trim();
      if (!t) return;
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== activeIdRef.current) return s;
          const dupe = s.memory.find((m) => m.kind === kind && m.text.toLowerCase() === t.toLowerCase());
          if (dupe) return s;
          return {
            ...s,
            updatedAt: Date.now(),
            memory: [{ id: uid(), kind, text: t, source, createdAt: Date.now(), reviews: 0 }, ...s.memory],
          };
        }),
      );
    },
    [],
  );

  const updateMemory = useCallback(
    (id: string, p: Partial<MemoryItem>) =>
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeIdRef.current
            ? { ...s, memory: s.memory.map((m) => (m.id === id ? { ...m, ...p } : m)) }
            : s,
        ),
      ),
    [],
  );

  const deleteMemory = useCallback(
    (id: string) =>
      setSessions((prev) =>
        prev.map((s) => (s.id === activeIdRef.current ? { ...s, memory: s.memory.filter((m) => m.id !== id) } : s)),
      ),
    [],
  );

  const reviewMemory = useCallback(
    (id: string, ok: boolean) =>
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeIdRef.current
            ? {
                ...s,
                memory: s.memory.map((m) =>
                  m.id === id
                    ? {
                        ...m,
                        reviews: m.reviews + 1,
                        lastReview: Date.now(),
                        settled: ok,
                        kind: ok ? ("known" as MemoryKind) : m.kind,
                      }
                    : m,
                ),
              }
            : s,
        ),
      ),
    [],
  );

  const clearMemory = useCallback(
    () => setSessions((prev) => prev.map((s) => (s.id === activeIdRef.current ? { ...s, memory: [] } : s))),
    [],
  );

  const recallAsk = useCallback(() => {
    const s = sessions.find((x) => x.id === activeIdRef.current);
    if (!s) return;
    const gaps = s.memory.filter((m) => m.kind === "gap" || m.kind === "misconception" || m.kind === "term");
    if (!gaps.length) return toast("info", "Nothing logged as shaky yet — the list builds up as you answer checks.");
    const list = gaps.map((m) => `- ${m.text}`).join("\n");
    sendRef.current(
      `Revisit check. Here are the things I've logged as shaky during this session:\n\n${list}\n\nTest me on them without help — one at a time, don't tell me which method to use, and don't re-teach until I've tried. Then tell me honestly which ones I actually understand.`,
    );
  }, [sessions, toast]);

  /* ---------------- practice ---------------- */
  const addProblems = useCallback(
    (items: { text: string; tier: number }[]) => {
      if (!items.length) return toast("info", "No numbered problem list found in that reply.");
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== activeIdRef.current) return s;
          const have = new Set(s.problems.map((p) => p.text));
          const fresh = items
            .filter((i) => !have.has(i.text))
            .map<Problem>((i) => ({ id: uid(), text: i.text, tier: i.tier, status: "untried", attempt: "", hints: [], createdAt: Date.now() }));
          return { ...s, problems: [...s.problems, ...fresh], updatedAt: Date.now() };
        }),
      );
      toast("ok", `Added ${items.length} problem${items.length > 1 ? "s" : ""} to the board`);
    },
    [toast],
  );

  const addProblem = useCallback(
    (text: string, tier = 1) => addProblems([{ text, tier }]),
    [addProblems],
  );

  const updateProblem = useCallback(
    (id: string, p: Partial<Problem>) =>
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeIdRef.current
            ? { ...s, problems: s.problems.map((x) => (x.id === id ? { ...x, ...p } : x)) }
            : s,
        ),
      ),
    [],
  );

  const deleteProblem = useCallback(
    (id: string) =>
      setSessions((prev) =>
        prev.map((s) => (s.id === activeIdRef.current ? { ...s, problems: s.problems.filter((x) => x.id !== id) } : s)),
      ),
    [],
  );

  const submitAttempt = useCallback(
    (id: string) => {
      const s = sessions.find((x) => x.id === activeIdRef.current);
      const p = s?.problems.find((x) => x.id === id);
      if (!p || !p.attempt.trim()) return toast("err", "Write your attempt first.");
      updateProblem(id, { status: "attempted" });
      sendRef.current(
        `Practice problem (difficulty ${p.tier}/3):\n\n${p.text}\n\nMy attempt:\n\n${p.attempt.trim()}\n\nJudge my reasoning, not just the answer. If I'm wrong, guide me with one question rather than handing me the fix. If it's right, give me a harder variant.`,
      );
    },
    [sessions, toast, updateProblem],
  );

  const askHint = useCallback(
    (id: string) => {
      const s = sessions.find((x) => x.id === activeIdRef.current);
      const p = s?.problems.find((x) => x.id === id);
      if (!p) return;
      sendRef.current(
        `I'm stuck on practice problem (difficulty ${p.tier}/3):\n\n${p.text}\n\nGive me one hint only — the smallest nudge that gets me moving again. Don't solve it.`,
      );
    },
    [sessions],
  );

  /* ---------------- sources ---------------- */
  const addSource = useCallback(
    (title: string, text: string) => {
      const doc: SourceDoc = { id: uid(), title: title.trim() || "Untitled source", text, chars: text.length, addedAt: Date.now() };
      setSessions((prev) =>
        prev.map((s) => (s.id === activeIdRef.current ? { ...s, sources: [...s.sources, doc], updatedAt: Date.now() } : s)),
      );
      toast("ok", `“${doc.title}” attached — the tutor will treat it as the primary source`);
    },
    [toast],
  );

  const deleteSource = useCallback(
    (id: string) =>
      setSessions((prev) =>
        prev.map((s) => (s.id === activeIdRef.current ? { ...s, sources: s.sources.filter((d) => d.id !== id) } : s)),
      ),
    [],
  );

  /* ---------------- streaming ---------------- */
  const abort = useRef<AbortController | null>(null);
  const buf = useRef("");
  const timer = useRef<number | null>(null);
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const keysRef = useRef(keys);
  keysRef.current = keys;

  const stop = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
  }, []);

  const run = useCallback(
    async (history: ChatMessage[], sid: string, aid: string) => {
      const st = settingsRef.current;
      const p = providerById(st.providerId);
      const model = st.models[st.providerId] ?? p.models[0].id;
      const s = sessionsRef.current.find((x) => x.id === sid) ?? sessionsRef.current[0];
      const ctrl = new AbortController();
      abort.current = ctrl;
      setBusy(true);
      buf.current = "";
      let ttft = 0;
      const t0 = performance.now();

      const write = (fn: (m: ChatMessage) => ChatMessage) =>
        setSessions((prev) =>
          prev.map((x) => (x.id === sid ? { ...x, messages: x.messages.map((m) => (m.id === aid ? fn(m) : m)) } : x)),
        );

      const flush = () => {
        timer.current = null;
        if (!buf.current) return;
        const c = buf.current;
        buf.current = "";
        write((m) => ({ ...m, content: m.content + c }));
      };
      const schedule = () => {
        if (timer.current != null) return;
        timer.current = window.setTimeout(flush, 45);
      };

      try {
        const r = await streamChat({
          providerId: st.providerId,
          model,
          systemPrompt: buildSystemPrompt(s, st.strictCheckpoint),
          messages: history,
          temperature: st.temperature,
          topP: st.topP,
          maxTokens: st.maxTokens,
          stream: st.stream,
          keys: keysRef.current,
          customBaseUrl: st.customBaseUrl,
          demoSpeed: st.demoSpeed,
          session: s,
          signal: ctrl.signal,
          onDelta: (c) => {
            buf.current += c;
            schedule();
          },
          onFirstToken: () => {
            ttft = performance.now() - t0;
          },
        });
        if (timer.current != null) {
          clearTimeout(timer.current);
          flush();
        }
        const promptChars = history.reduce((n, m) => n + m.content.length, 0) + buildSystemPrompt(s, st.strictCheckpoint).length;
        const price = p.models.find((x) => x.id === model)?.price;
        write((m) => ({
          ...m,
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
        // track the focus concept from the check question
        const q = checkpointOf(r.text);
        if (q)
          setSessions((prev) =>
            prev.map((x) => (x.id === sid ? { ...x, focus: q.slice(0, 220), updatedAt: Date.now() } : x)),
          );
      } catch (e: any) {
        if (timer.current != null) {
          clearTimeout(timer.current);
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
        abort.current = null;
        setBusy(false);
        setSessions((prev) => prev.map((x) => (x.id === sid ? { ...x, updatedAt: Date.now() } : x)));
      }
    },
    [toast],
  );

  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;

  const runRef = useRef(run);
  runRef.current = run;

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
          x.id === sid
            ? { ...x, messages: [...history, assistant], started: true, updatedAt: Date.now() }
            : x,
        ),
      );

      // learn from explicit signals in what the student wrote
      const low = t.toLowerCase();
      if (/\bi'?m lost\b|\bi don'?t (get|understand)\b|\bno idea\b/.test(low))
        addMemory("gap", s.topic ? `${s.topic}: ${t.slice(0, 140)}` : t.slice(0, 140));
      else if (/\bi already know\b|\bi remember\b|\bwe covered\b/.test(low)) addMemory("known", t.slice(0, 160));
      else if (/\bmy course\b|\bmy lecturer\b|\bin lecture\b|\bthe notes say\b/.test(low))
        addMemory("term", t.slice(0, 160));

      void run(history, sid, aid);
    },
    [busy, addMemory, run],
  );

  const sendRef = useRef(send);
  sendRef.current = send;

  const openSession = useCallback(() => {
    const s = sessionsRef.current.find((x) => x.id === activeIdRef.current);
    if (!s) return;
    const first = s.messages[0]?.content;
    if (first && first.length > 40) {
      sendRef.current(`Continue with the next idea.`);
      return;
    }
    const aid = uid();
    setSessions((prev) =>
      prev.map((x) =>
        x.id === activeIdRef.current
          ? {
              ...x,
              started: true,
              messages: [
                ...x.messages,
                { id: uid(), role: "user", content: openingInstruction(x), createdAt: Date.now() },
                { id: aid, role: "assistant", content: "", createdAt: Date.now(), streaming: true, model: settingsRef.current.models[settingsRef.current.providerId] },
              ],
              updatedAt: Date.now(),
            }
          : x,
      ),
    );
    void run(
      [{ id: "open", role: "user", content: openingInstruction(s), createdAt: Date.now() }],
      activeIdRef.current,
      aid,
    );
  }, [run]);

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
    void run(msgs, s.id, aid);
  }, [busy, run]);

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
      void run(history, s.id, aid);
    },
    [busy, run],
  );

  const deleteMessage = useCallback(
    (id: string) =>
      setSessions((prev) =>
        prev.map((s) => (s.id === activeIdRef.current ? { ...s, messages: s.messages.filter((m) => m.id !== id) } : s)),
      ),
    [],
  );

  const closeSession = useCallback(
    () => setSessions((prev) => prev.map((s) => (s.id === activeIdRef.current ? { ...s, started: false } : s))),
    [],
  );

  const addSession = useCallback((title?: string) => {
    const s = blankSession(title);
    setSessions((prev) => [s, ...prev]);
    setActiveId(s.id);
  }, []);

  const selectSession = useCallback((id: string) => setActiveId(id), []);

  const deleteSession = useCallback((id: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (!next.length) return [blankSession()];
      return next;
    });
  }, []);

  const renameSession = useCallback(
    (id: string, title: string) =>
      setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, title: title || s.title } : s))),
    [],
  );

  const duplicateSession = useCallback((id: string) => {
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
    };
    setSessions((prev) => [copy, ...prev]);
    setActiveId(copy.id);
  }, []);

  const toast_ = useCallback((kind: Toast["kind"], t: string) => toast(kind, t), [toast]);

  const wipe = useCallback(() => {
    localStorage.removeItem(KEY);
    const s = blankSession();
    setSessions([s]);
    setActiveId(s.id);
    setKeys({});
    setSettingsState({ ...DEFAULT_SETTINGS });
  }, []);

  const model = settings.models[settings.providerId] ?? providerById(settings.providerId).models[0].id;
  const lastAssistant = [...(session?.messages ?? [])].reverse().find((m) => m.role === "assistant");
  const awaiting = !busy && lastAssistant?.content ? checkpointOf(lastAssistant.content) : null;

  const value: Store = {
    sessions,
    session: session ?? sessions[0],
    settings,
    keys,
    toasts,
    busy,
    model,
    providerName: providerById(settings.providerId).name,
    rehearsal: settings.providerId === "demo",
    awaiting: awaiting ?? null,
    awaitingId: awaiting ? lastAssistant?.id ?? null : null,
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
    recallAsk,
    clearMemory,
    addProblems,
    addProblem,
    updateProblem,
    deleteProblem,
    submitAttempt,
    askHint,
    addSource,
    deleteSource,
    setSettings,
    setKey,
    setModel,
    toast: toast_,
    dismissToast: (id: string) => setToasts((t) => t.filter((x) => x.id !== id)),
    wipe,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export { REHEARSAL_OPENING };

export function sessionToMarkdown(s: Session) {
  const L = [`# ${s.title}`, "", s.topic ? `**Topic:** ${s.topic}` : "", "", "## Memory", ...s.memory.map((m) => `- **${m.kind}** — ${m.text}`), "", "## Transcript"];
  for (const m of s.messages) L.push("", `### ${m.role === "user" ? "Me" : m.model ? `Tutor · ${m.model}` : "Tutor"}`, "", m.content);
  return L.join("\n");
}

export const estTokens = (s: string) => Math.max(1, Math.round(s.length / 3.8));
