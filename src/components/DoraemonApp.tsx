import { speakAsDoraemon, stopDoraemonSpeech } from "../utils/doraemonVoice";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Code2,
  FileText,
  KeyRound,
  Maximize2,
  Minimize2,
  Moon,
  Orbit,
  PanelLeft,
  Play,
  RefreshCw,
  Repeat2,
  Sun,
  TrendingUp,
  Volume2,
} from "lucide-react";
import { DoraemonCharacter } from "./doraemon/DoraemonCharacter";
import { DoraemonEntrance } from "./doraemon/DoraemonEntrance";
import { Sidebar } from "./Sidebar";
import { Composer } from "./Composer";
import { MarkdownLesson } from "./MarkdownLesson";
import { PocketDrawer, type PocketTab } from "./PocketDrawer";
import { ModelPickerModal } from "./ModelPickerModal";
import { applyThemeToDocument, getTheme } from "@/lib/themes";
import { buildDoraemonSystemPrompt, getProvider } from "@/lib/providers";
import { streamDirectAiChat } from "@/lib/clientAi";
import { acquireWakeLock, type WakeLockHandle } from "@/lib/keepAwake";
import { onAppForeground } from "@/lib/lifecycle";
import { beginStream, endStream, isRestorableStream, patchStream, readStream } from "@/lib/streamJournal";
import {
  addLocalMemoryItem,
  addLocalSourceDoc,
  createLocalStudy,
  deleteLocalMemoryItem,
  deleteLocalSourceDoc,
  deleteLocalStudy,
  exportWorkspaceBackup,
  getLocalStudyDetail,
  getProviderApiKey,
  hydrateBrowserKeys,
  importWorkspaceBackup,
  loadLocalWorkspace,
  recordUserTurnInStudy,
  saveAssistantTurnInStudy,
  saveLocalSettings,
  updateLocalMemoryItem,
  updateLocalStudy,
} from "@/lib/storage";
import type {
  AttachmentItem,
  ChatMessage,
  DoraemonMood,
  MemoryItem,
  MemoryKind,
  SourceDocument,
  StudyMode,
  StudySummary,
  WorkspaceSettings,
} from "@/lib/types";
import { cn, uid } from "@/lib/cn";
import {
  DEMO_MEMORY,
  DEMO_MESSAGES,
  DEMO_SETTINGS,
  DEMO_SOURCES,
  DEMO_STUDIES,
  DEMO_STUDY_ID,
  getDemoReply,
} from "@/lib/demoData";

const STARTER_CARDS = [
  {
    title: "Intuition behind derivatives",
    subtitle: "Deep concepts · From first principles",
    prompt: "Teach me derivatives from first principles — start with why we need them before any formulas.",
    mode: "understanding" as StudyMode,
    icon: <TrendingUp size={15} />,
  },
  {
    title: "Why orbits never fall",
    subtitle: "Deep concepts · Physics intuition",
    prompt: "Teach me from first principles why satellites and astronauts stay in orbit instead of falling straight down.",
    mode: "understanding" as StudyMode,
    icon: <Orbit size={15} />,
  },
  {
    title: "Why is the sky blue?",
    subtitle: "Direct answers · Clear & concise",
    prompt: "Why is the daytime sky blue and crimson-orange at sunset?",
    mode: "chat" as StudyMode,
    icon: <Compass size={15} />,
  },
  {
    title: "How recursion works in memory",
    subtitle: "Deep concepts · Call stack intuition",
    prompt: "Help me truly understand recursion and the call stack from first principles.",
    mode: "understanding" as StudyMode,
    icon: <Code2 size={15} />,
  },
];

const COMPANION_STATUS: Record<
  DoraemonMood | "checkpoint",
  { title: string; subtitle: string }
> = {
  sitting: {
    title: "Right here with you.",
    subtitle: "Ask a direct question or build intuition step by step.",
  },
  waving: {
    title: "Your turn, friend.",
    subtitle: "Take your time — I'm right here when you're ready.",
  },
  checkpoint: {
    title: "Your turn, friend.",
    subtitle: "Try the check above in your own words — no rush.",
  },
  thinking: {
    title: "Give me a moment…",
    subtitle: "Finding the clearest path from first principles.",
  },
  writing: {
    title: "Working through it…",
    subtitle: "Putting the idea into words, one step at a time.",
  },
  celebrate: {
    title: "There we go!",
    subtitle: "Let that idea settle for a moment.",
  },
  sleepy: {
    title: "Resting quietly…",
    subtitle: "Ready whenever curiosity strikes again.",
  },
};

export function DoraemonApp({ demoMode = false }: { demoMode?: boolean }) {
  const initialData = useMemo(
    () =>
      demoMode
        ? {
            settings: DEMO_SETTINGS,
            studies: DEMO_STUDIES,
            memory: DEMO_MEMORY,
          }
        : loadLocalWorkspace(),
    [demoMode]
  );

  const [booting, setBooting] = useState(!demoMode);
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  const [pocketOpen, setPocketOpen] = useState(false);
  const [pocketTab, setPocketTab] = useState<PocketTab>("memory");
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [modelPickerNotice, setModelPickerNotice] = useState<string | null>(null);

  // LocalStorage-Backed Workspace State (React-only in demo mode)
  const [settings, setSettings] = useState<WorkspaceSettings>(initialData.settings);
  const [studies, setStudies] = useState<StudySummary[]>(initialData.studies);
  const [activeStudyId, setActiveStudyId] = useState<string | null>(
    demoMode ? DEMO_STUDY_ID : null
  );
  const [messages, setMessages] = useState<ChatMessage[]>(
    demoMode ? DEMO_MESSAGES[DEMO_STUDY_ID] : []
  );
  const [sources, setSources] = useState<SourceDocument[]>(demoMode ? DEMO_SOURCES : []);
  const [memory, setMemory] = useState<MemoryItem[]>(initialData.memory);
  const [demoDetails, setDemoDetails] = useState<Record<string, ChatMessage[]>>(
    demoMode ? DEMO_MESSAGES : {}
  );

  // Composer & Streaming State
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState<StudyMode>("understanding");
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [composerFocused, setComposerFocused] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [streamingPhase, setStreamingPhase] = useState<"thinking" | "writing" | null>(null);
  const [justCelebrated, setJustCelebrated] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const streamBufferRef = useRef("");
  const wakeLockRef = useRef<WakeLockHandle | null>(null);
  const pendingSendRef = useRef<{ prompt: string; mode: StudyMode } | null>(null);

  // Automatic Context-Driven Doraemon Companion State
  const [greetingWave, setGreetingWave] = useState(false);
  const [idleSleepy, setIdleSleepy] = useState(false);

  // Scroll, Fullscreen & Toast State
  const scrollerRef = useRef<HTMLDivElement>(null);
  const composerSurfaceRef = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  // The top bar only gains elevation once there is content scrolling under it.
  const [scrolled, setScrolled] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedPrompts, setExpandedPrompts] = useState<Set<string>>(new Set());
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2600);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const resetIdle = () => {
      setIdleSleepy(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdleSleepy(true), 45000);
    };
    resetIdle();
    window.addEventListener("mousemove", resetIdle, { passive: true });
    window.addEventListener("keydown", resetIdle, { passive: true });
    window.addEventListener("pointerdown", resetIdle, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("mousemove", resetIdle);
      window.removeEventListener("keydown", resetIdle);
      window.removeEventListener("pointerdown", resetIdle);
    };
  }, []);

  const syncFromStorage = useCallback(() => {
    if (demoMode) return;
    const fresh = loadLocalWorkspace();
    setSettings(fresh.settings);
    setStudies(fresh.studies);
    setMemory(fresh.memory);
  }, [demoMode]);

  useEffect(() => {
    if (demoMode) return;
    let active = true;
    void hydrateBrowserKeys().then(() => {
      if (active) syncFromStorage();
    });
    return () => {
      active = false;
    };
  }, [syncFromStorage, demoMode]);

  // Pick the answer back up after the OS closed or froze the WebView, and keep
  // the on-screen text honest whenever the app comes back to the foreground.
  const restoredPendingRef = useRef(false);
  useEffect(() => {
    if (demoMode || restoredPendingRef.current) return;
    restoredPendingRef.current = true;

    const journal = readStream();
    if (journal && isRestorableStream(journal)) {
      const detail = getLocalStudyDetail(journal.studyId);
      if (detail) {
        saveAssistantTurnInStudy({
          studyId: journal.studyId,
          content: journal.content.trim(),
          modelId: journal.modelId,
          stats: null,
          interrupted: true,
        });
        const fresh = getLocalStudyDetail(journal.studyId);
        setActiveStudyId(journal.studyId);
        setMessages(fresh?.messages ?? []);
        setSources(fresh?.sources ?? []);
        setMode(journal.mode);
        setStudies(loadLocalWorkspace().studies);
        showToast("Picked up the answer where the app left off.");
      }
    }
    if (journal) endStream();
  }, [demoMode, showToast]);

  useEffect(() => {
    if (demoMode) return;
    return onAppForeground(() => {
      // A backgrounded page can drop React updates; repaint from the live buffer.
      if (streamBufferRef.current) {
        const snapshot = streamBufferRef.current;
        setMessages((prev) =>
          prev.map((m) => (m.streaming ? { ...m, content: snapshot } : m))
        );
      }
      syncFromStorage();
    });
  }, [demoMode, syncFromStorage]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    if (messages.length === 0) {
      el.scrollTop = 0;
      return;
    }
    if (atBottom) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, atBottom]);

  const activeTheme = useMemo(() => getTheme(settings.theme), [settings.theme]);

  // Theme both the app container and global surfaces (including sibling dialogs).
  useEffect(() => {
    applyThemeToDocument(activeTheme);
  }, [activeTheme]);

  // Track Fullscreen API capability & state
  useEffect(() => {
    if (typeof document === "undefined") return;
    setCanFullscreen(Boolean(document.fullscreenEnabled));
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (typeof document === "undefined") return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen({ navigationUI: "show" });
      }
    } catch {
      // ignore if disallowed by WebView/iframe
    }
  }, []);

  const activeProvider = useMemo(() => getProvider(settings.providerId), [settings.providerId]);
  const hasActiveKey = demoMode || Boolean(
    !activeProvider.needsKey || settings.configuredProviders[activeProvider.id]?.hasKey
  );

  const activeModelLabel = useMemo(() => {
    const fetched = settings.fetchedModels?.[activeProvider.id]?.find(
      (m) => m.id === settings.modelId
    );
    if (fetched) return fetched.id;
    const curated = activeProvider.models.find((m) => m.id === settings.modelId);
    return curated?.label ?? settings.modelId;
  }, [activeProvider, settings.fetchedModels, settings.modelId]);

  const awaitingCheckpoint = useMemo(() => {
    if (streaming || messages.length === 0) return false;
    const last = messages[messages.length - 1];
    return last.role === "assistant" && /\[!check\]/i.test(last.content);
  }, [messages, streaming]);

  // System automatically chooses Doraemon's mood from live conversation state
  const liveMood: DoraemonMood = useMemo(() => {
    if (streamingPhase === "thinking") return "thinking";
    if (streamingPhase === "writing") return "writing";
    if (justCelebrated) return "celebrate";
    if (greetingWave && messages.length === 0) return "waving";
    if (idleSleepy && !composerFocused) return "sleepy";
    return "sitting";
  }, [streamingPhase, justCelebrated, greetingWave, messages.length, idleSleepy, composerFocused]);

  const companionCopy = useMemo(() => {
    if (streamingPhase === "thinking") return COMPANION_STATUS.thinking;
    if (streamingPhase === "writing") return COMPANION_STATUS.writing;
    if (justCelebrated) return COMPANION_STATUS.celebrate;
    if (awaitingCheckpoint) return COMPANION_STATUS.checkpoint;
    if (idleSleepy && !composerFocused) return COMPANION_STATUS.sleepy;
    return COMPANION_STATUS.sitting;
  }, [streamingPhase, justCelebrated, awaitingCheckpoint, idleSleepy, composerFocused]);

  const updateSettings = useCallback((patch: Record<string, unknown>) => {
    if (demoMode) {
      setSettings((prev) => ({ ...prev, ...patch }) as WorkspaceSettings);
      return;
    }
    const next = saveLocalSettings(patch);
    setSettings(next);
  }, [demoMode]);

  const handleNewChat = useCallback(() => {
    abortRef.current?.abort();
    setStreaming(false);
    setStreamingPhase(null);
    setActiveStudyId(null);
    setMessages([]);
    setSources([]);
    setDraft("");
    setAttachments([]);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      } else if (mod && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setPocketOpen((v) => !v);
      } else if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setModelPickerNotice(null);
        setModelPickerOpen((v) => !v);
      } else if (mod && e.key.toLowerCase() === "n") {
        e.preventDefault();
        handleNewChat();
      } else if (e.key === "Escape" && streaming) {
        abortRef.current?.abort();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleNewChat, streaming]);

  const handleSelectStudy = useCallback((id: string) => {
    abortRef.current?.abort();
    setActiveStudyId(id);
    setAtBottom(true);
    setJustCelebrated(false);

    if (demoMode) {
      setMessages(demoDetails[id] ?? []);
      setSources(id === DEMO_STUDY_ID ? DEMO_SOURCES : []);
      setMode(
        DEMO_STUDIES.find((s) => s.id === id)?.mode ?? "understanding"
      );
      return;
    }

    const detail = getLocalStudyDetail(id);
    if (detail) {
      setMessages(detail.messages ?? []);
      setSources(detail.sources ?? []);
      setMode(detail.mode ?? "understanding");
    }
  }, [demoMode, demoDetails]);

  const handleTogglePin = (id: string, nextPinned: boolean) => {
    if (demoMode) {
      setStudies((prev) => prev.map((s) => (s.id === id ? { ...s, pinned: nextPinned } : s)));
      return;
    }
    setStudies(updateLocalStudy(id, { pinned: nextPinned }));
  };

  const handleRenameStudy = (id: string, title: string) => {
    if (demoMode) {
      setStudies((prev) => prev.map((s) => (s.id === id ? { ...s, title } : s)));
      return;
    }
    setStudies(updateLocalStudy(id, { title }));
  };

  const handleDeleteStudy = (id: string) => {
    if (demoMode) {
      setStudies((prev) => prev.filter((s) => s.id !== id));
      setDemoDetails((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      if (activeStudyId === id) handleNewChat();
      return;
    }
    const nextList = deleteLocalStudy(id);
    setStudies(nextList);
    setMemory(loadLocalWorkspace().memory);
    if (activeStudyId === id) {
      handleNewChat();
    }
  };

  // Local-only simulated reply for `?demo=app` — never calls an API or touches storage.
  const sendDemoMessage = useCallback(
    async (overridePrompt?: string, regenerate = false) => {
      const current: ChatMessage[] =
        demoDetails[activeStudyId ?? ""] ?? (activeStudyId ? messages : []);

      // Regenerating replaces the trailing answer instead of appending a turn.
      const history = [...current];
      if (regenerate) {
        while (history.length > 0 && history[history.length - 1].role === "assistant") {
          history.pop();
        }
      }
      const lastUserPrompt = [...history].reverse().find((m) => m.role === "user")?.content ?? "";
      const text = (regenerate ? lastUserPrompt : (overridePrompt ?? draft)).trim();
      if ((!text && attachments.length === 0) || streaming) return;

      if (!regenerate) {
        setDraft("");
        setAttachments([]);
      }

      const studyId = activeStudyId ?? `demo-study-${uid("local")}`;
      if (!activeStudyId) {
        setStudies((prev) => [
          {
            ...DEMO_STUDIES[0],
            id: studyId,
            title: text.length > 54 ? `${text.slice(0, 51).trim()}…` : text || "New study",
            topic: text || "New study",
            mode,
            pinned: false,
            messageCount: 0,
            sourceCount: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      }

      const base: ChatMessage[] = studyId === activeStudyId ? history : current;
      const nowIso = new Date().toISOString();
      const userMsg: ChatMessage = {
        id: uid("demo_u"),
        studyId,
        role: "user",
        content: text,
        model: settings.modelId,
        attachments: regenerate ? [] : attachments,
        stats: null,
        createdAt: nowIso,
      };
      const nextTurn = regenerate ? [...base] : [...base, userMsg];
      const assistantId = uid("demo_a");
      const placeholder: ChatMessage = {
        id: assistantId,
        studyId,
        role: "assistant",
        content: "",
        model: settings.modelId,
        attachments: [],
        stats: null,
        createdAt: nowIso,
        streaming: true,
      };

      setActiveStudyId(studyId);
      setMessages([...nextTurn, placeholder]);
      setStreaming(true);
      setStreamingPhase("thinking");
      setAtBottom(true);

      const controller = new AbortController();
      abortRef.current = controller;
      const reply = getDemoReply(text || "course notes");
      const chunks = reply.match(/\S+\s*/g) ?? [reply];
      let acc = "";

      try {
        await new Promise((r) => setTimeout(r, 420));
        if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
        setStreamingPhase("writing");
        for (let i = 0; i < chunks.length; i += 6) {
          if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
          acc += chunks.slice(i, i + 6).join("");
          const snapshot = acc;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: snapshot } : m))
          );
          await new Promise((r) => setTimeout(r, 16));
        }
        const finalMsg: ChatMessage = {
          ...placeholder,
          content: reply,
          streaming: false,
          stats: { ms: 1180, tokens: 342, mode, provider: settings.providerId },
        };
        setMessages((prev) => prev.map((m) => (m.id === assistantId ? finalMsg : m)));
        setDemoDetails((prev) => ({ ...prev, [studyId]: [...nextTurn, finalMsg] }));
        setStudies((prev) =>
          prev.map((s) =>
            s.id === studyId
              ? { ...s, messageCount: (s.messageCount || 0) + 2, updatedAt: nowIso }
              : s
          )
        );
        setJustCelebrated(true);
        setTimeout(() => setJustCelebrated(false), 2600);
      } catch {
        const stopped: ChatMessage = {
          ...placeholder,
          content: acc.trim() || "*Stopped.*",
          streaming: false,
        };
        setMessages((prev) => prev.map((m) => (m.id === assistantId ? stopped : m)));
        setDemoDetails((prev) => ({ ...prev, [studyId]: [...nextTurn, stopped] }));
      } finally {
        setStreaming(false);
        setStreamingPhase(null);
      }
    },
    [activeStudyId, attachments, demoDetails, draft, messages, mode, settings.modelId, settings.providerId, streaming]
  );

  // Pure Client-Side AI Streaming + LocalStorage Persistence
  const sendMessage = useCallback(
    async (
      overridePrompt?: string,
      overrideMode?: StudyMode,
      isRegenerate = false,
      bypassKeyGuard = false
    ) => {
      const text = (overridePrompt ?? draft).trim();
      const effectiveMode = overrideMode ?? mode;

      if ((!text && attachments.length === 0 && !isRegenerate) || streaming) return;

      if (demoMode) {
        await sendDemoMessage(overridePrompt, isRegenerate);
        return;
      }

      // Ensure encrypted key vault is hydrated so post-modal auto-send or early sends always see saved keys
      await hydrateBrowserKeys();
      const latestWorkspace = loadLocalWorkspace();
      const currentSettings = latestWorkspace.settings;
      const provider = getProvider(currentSettings.providerId);
      const modelId = currentSettings.modelId || provider.models[0]?.id || "gemini-2.5-flash";
      const apiKey = getProviderApiKey(provider.id);

      if (!bypassKeyGuard && provider.needsKey && !apiKey) {
        if (!isRegenerate) {
          pendingSendRef.current = { prompt: text, mode: effectiveMode };
          if (overridePrompt) setDraft(overridePrompt);
        }
        setModelPickerNotice("Pick a model and enter your API key — your message will send right away.");
        setModelPickerOpen(true);
        return;
      }

      if (provider.needsKey && !apiKey) {
        setModelPickerNotice(`Add an API key for ${provider.name} to chat with ${modelId}.`);
        setModelPickerOpen(true);
        return;
      }

      const currentAtts = isRegenerate ? [] : [...attachments];
      if (!isRegenerate) {
        setDraft("");
        setAttachments([]);
      }

      // Persist user turn & attachments in localStorage immediately
      const { study: savedStudy, allMemories } = recordUserTurnInStudy({
        studyId: activeStudyId,
        prompt: text,
        mode: effectiveMode,
        modelId,
        attachments: currentAtts,
        regenerate: isRegenerate,
      });

      setActiveStudyId(savedStudy.id);
      setSources(savedStudy.sources);
      setStudies(loadLocalWorkspace().studies);

      const tempAssistantId = uid("stream_a");
      const nowIso = new Date().toISOString();

      setMessages([
        ...savedStudy.messages,
        {
          id: tempAssistantId,
          studyId: savedStudy.id,
          role: "assistant",
          content: "",
          model: modelId,
          attachments: [],
          stats: null,
          createdAt: nowIso,
          streaming: true,
        },
      ]);

      setStreaming(true);
      setStreamingPhase("thinking");
      setJustCelebrated(false);
      setAtBottom(true);

      const hasAssistantReply = savedStudy.messages.some(
        (m) => m.role === "assistant" && m.content.trim().length > 0
      );

      const systemPrompt = buildDoraemonSystemPrompt({
        mode: effectiveMode,
        topic: savedStudy.topic,
        level: savedStudy.level,
        goal: savedStudy.goal,
        displayName: currentSettings.displayName,
        hasAssistantReply,
        strictCheckpoint: true,
        sources: savedStudy.sources,
        memory: allMemories.slice(0, 25),
      });

      const chatHistory = savedStudy.messages
        .filter((m) => m.role === "user" || m.role === "assistant")
        .map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
          attachments: m.attachments ?? [],
        }));

      const controller = new AbortController();
      abortRef.current = controller;
      let streamedSoFar = "";
      streamBufferRef.current = "";

      // Survive the app being backgrounded or killed: journal every few
      // hundred milliseconds, and hold a wake lock while the answer streams.
      beginStream({
        assistantId: tempAssistantId,
        studyId: savedStudy.id,
        modelId,
        providerId: provider.id,
        mode: effectiveMode,
      });
      let turnFinished = false;
      void acquireWakeLock().then((handle) => {
        if (!handle) return;
        if (turnFinished) {
          handle.release();
          return;
        }
        wakeLockRef.current?.release();
        wakeLockRef.current = handle;
      });

      try {
        const result = await streamDirectAiChat({
          providerId: provider.id,
          modelId,
          apiKey,
          customBaseUrl: currentSettings.customBaseUrl,
          systemPrompt,
          history: chatHistory,
          signal: controller.signal,
          onDelta: (chunk) => {
            streamedSoFar += chunk;
            streamBufferRef.current = streamedSoFar;
            patchStream(streamedSoFar);
            setStreamingPhase("writing");
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, content: streamedSoFar } : m
              )
            );
          },
        });

        const persistedMsg = saveAssistantTurnInStudy({
          studyId: savedStudy.id,
          content: result.fullText,
          modelId,
          stats: {
            ms: result.ms,
            tokens: result.tokens,
            mode: effectiveMode,
            provider: provider.id,
          },
        });

        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAssistantId ? { ...persistedMsg, streaming: false } : m
          )
        );

        setJustCelebrated(true);
        setTimeout(() => setJustCelebrated(false), 2600);
        syncFromStorage();
      } catch (err) {
        if ((err as Error)?.name === "AbortError") {
          const partialContent = streamedSoFar.trim() || "*Stopped.*";
          const stoppedMsg = saveAssistantTurnInStudy({
            studyId: savedStudy.id,
            content: partialContent,
            modelId,
            stats: null,
          });
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId ? { ...stoppedMsg, streaming: false } : m
            )
          );
          syncFromStorage();
        } else {
          const msg = err instanceof Error ? err.message : "Request failed";
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId ? { ...m, streaming: false, error: msg } : m
            )
          );
        }
      } finally {
        turnFinished = true;
        endStream();
        wakeLockRef.current?.release();
        wakeLockRef.current = null;
        streamBufferRef.current = "";
        setStreaming(false);
        setStreamingPhase(null);
      }
    },
    [activeStudyId, attachments, demoMode, draft, mode, sendDemoMessage, streaming, syncFromStorage]
  );

  // LocalStorage Memory & Course Notes Handlers
  const handleAddMemory = (kind: MemoryKind, text: string) => {
    if (demoMode) {
      const item: MemoryItem = {
        id: uid("demo_mem"),
        studyId: activeStudyId,
        kind,
        text,
        source: "student",
        settled: false,
        reviews: 0,
        nextReviewAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };
      setMemory((prev) => [item, ...prev]);
      showToast("Saved to 4D Pocket Memory!");
      return;
    }
    const item = addLocalMemoryItem({ studyId: activeStudyId, kind, text });
    setMemory((prev) => [item, ...prev]);
    showToast("Saved to 4D Pocket Memory!");
  };

  const handleToggleMemorySettled = (id: string, settled: boolean) => {
    if (!demoMode) updateLocalMemoryItem(id, { settled, markReviewed: true });
    setMemory((prev) => prev.map((m) => (m.id === id ? { ...m, settled } : m)));
  };

  const handleDeleteMemory = (id: string) => {
    if (!demoMode) deleteLocalMemoryItem(id);
    setMemory((prev) => prev.filter((m) => m.id !== id));
  };

  const handleAddSource = (title: string, content: string) => {
    if (demoMode) {
      const doc: SourceDocument = {
        id: uid("demo_src"),
        studyId: activeStudyId ?? DEMO_STUDY_ID,
        title,
        content,
        charCount: content.length,
        createdAt: new Date().toISOString(),
      };
      setSources((prev) => [doc, ...prev]);
      showToast(`Attached "${title}" locally!`);
      return;
    }
    let targetStudyId = activeStudyId;
    if (!targetStudyId) {
      const created = createLocalStudy({ title, topic: title, mode });
      targetStudyId = created.id;
      setActiveStudyId(created.id);
    }

    const doc = addLocalSourceDoc(targetStudyId, title, content);
    setSources((prev) => [doc, ...prev]);
    setStudies(loadLocalWorkspace().studies);
    showToast(`Attached "${title}" locally!`);
  };

  const handleDeleteSource = (sourceId: string) => {
    if (!activeStudyId) return;
    if (!demoMode) deleteLocalSourceDoc(activeStudyId, sourceId);
    setSources((prev) => prev.filter((s) => s.id !== sourceId));
    if (!demoMode) setStudies(loadLocalWorkspace().studies);
  };

  const handleExportBackup = () => {
    if (demoMode) {
      showToast("Preview mode — export is disabled in the demo.");
      return;
    }
    const json = exportWorkspaceBackup();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `doraemon-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported local backup JSON!");
  };

  const handleImportBackup = async (file: File) => {
    if (demoMode) {
      showToast("Preview mode — import is disabled in the demo.");
      return;
    }
    try {
      const text = await file.text();
      const next = importWorkspaceBackup(text);
      setSettings(next.settings);
      setStudies(next.studies);
      setMemory(next.memory);
      showToast("Restored studies & memory from backup!");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not import backup file.");
    }
  };

  const speakMessage = (m: ChatMessage) => {
    if (speakingId === m.id) {
      stopDoraemonSpeech();
      setSpeakingId(null);
      return;
    }
    setSpeakingId(m.id);
    void speakAsDoraemon(
      m.content,
      () => setSpeakingId(null),
      (message) => showToast(message),
    );
  };

  const activeStudyTitle = useMemo(
    () => studies.find((s) => s.id === activeStudyId)?.title ?? "",
    [studies, activeStudyId]
  );

  const isNewChat = messages.length === 0;

  return (
    <div
      style={{
        ...(activeTheme.vars as CSSProperties),
        colorScheme: activeTheme.dark ? "dark" : "light",
      }}
      className="fixed inset-0 isolate flex h-dvh w-screen overflow-hidden antialiased transition-colors duration-200"
    >
      {/* Ambient aurora art direction — fixed behind the whole app */}
      <div className="aurora-backdrop" aria-hidden="true" />
      <div
        className="app-workspace relative z-10 flex h-full w-full overflow-hidden"
        style={{
          color: "var(--text-primary)",
        }}
      >
        {/* Rebuilt Doraemon Opening Entrance */}
        {booting && (
          <DoraemonEntrance
            onComplete={() => {
              setBooting(false);
              setGreetingWave(true);
              setTimeout(() => setGreetingWave(false), 1800);
            }}
          />
        )}

        {/* Left Collapsible Sidebar */}
        <Sidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          studies={studies}
          activeStudyId={activeStudyId}
          onSelectStudy={handleSelectStudy}
          onNewChat={handleNewChat}
          onTogglePin={handleTogglePin}
          onRenameStudy={handleRenameStudy}
          onDeleteStudy={handleDeleteStudy}
          theme={settings.theme}
          onChangeTheme={(t) => updateSettings({ theme: t })}
          onOpenModelPicker={() => {
            setModelPickerNotice(null);
            setModelPickerOpen(true);
          }}
          activeModelLabel={`${activeProvider.shortName} · ${activeModelLabel}`}
          hasActiveKey={hasActiveKey}
        />

        {/* Main Center Full-Screen Workspace */}
        <main className="app-stage relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Top Bar — quiet, single-row navigation */}
          <header
            className={cn(
              "app-header relative z-20 shrink-0 border-b transition-shadow duration-200",
              scrolled && "app-header-scrolled"
            )}
            style={{
              /* Tinted hairline, matched to the sidebar brand rule so the two
                 meet as one continuous line across the full app width. */
              borderColor: "var(--header-line)",
              paddingTop: "var(--safe-top)",
              paddingLeft: sidebarOpen ? undefined : "var(--safe-left)",
              paddingRight: pocketOpen ? undefined : "var(--safe-right)",
            }}
          >
            <div className="app-header-inner flex items-center justify-between gap-2 px-3 sm:px-5">
              <div className="app-header-model flex min-w-0 items-center gap-1.5">
                {!sidebarOpen && (
                  <button
                    type="button"
                    onClick={() => setSidebarOpen(true)}
                    title="Open sidebar (⌘B)"
                    aria-label="Open sidebar"
                    className="app-icon-button icon-btn h-9 w-9 rounded-xl"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <PanelLeft size={18} />
                  </button>
                )}

                {/* Collapsed sidebar hands the product identity over to the top
                    bar, so the workspace is never anonymous. */}
                {!sidebarOpen && (
                  <span
                    className="hidden shrink-0 items-center gap-2 sm:inline-flex"
                    aria-hidden="true"
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border"
                      style={{
                        borderColor: "var(--border-subtle)",
                        background: "var(--bg-elevated)",
                      }}
                    >
                      <DoraemonCharacter avatarOnly size={20} />
                    </span>
                    <span
                      className="hidden border-l pl-3 text-[13.5px] font-bold tracking-tight lg:inline"
                      style={{
                        borderColor: "var(--header-line)",
                        color: "var(--text-primary)",
                      }}
                    >
                      Doraemon
                    </span>
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setModelPickerNotice(null);
                    setModelPickerOpen(true);
                  }}
                  title="Switch AI model or configure API key (⌘K)"
                  className="app-model-button inline-flex max-w-full min-w-0 items-center gap-2 rounded-xl border px-3 py-2 text-[13px] font-semibold transition-all hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
                  style={{
                    color: "var(--text-primary)",
                    background: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span
                    className={cn(
                      "h-2 w-2 shrink-0 rounded-full shadow-[0_0_0_3px_var(--bg-hover)]",
                      hasActiveKey ? "bg-emerald-500" : "bg-amber-500"
                    )}
                  />
                  <span className="app-model-label truncate">{activeModelLabel}</span>
                  {!hasActiveKey && (
                    <span
                      className="app-model-status hidden sm:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                      style={{
                        background: "var(--dora-blue-soft)",
                        color: "var(--accent-text)",
                      }}
                    >
                      <KeyRound size={10.5} />
                      <span>Set Key</span>
                    </span>
                  )}
                  <ChevronDown size={14} className="shrink-0" style={{ color: "var(--text-muted)" }} />
                </button>

                {!isNewChat && activeStudyTitle && (
                  <span
                    className="hidden max-w-[240px] truncate border-l pl-3 text-[12.5px] lg:inline"
                    style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
                  >
                    {activeStudyTitle}
                  </span>
                )}
              </div>

              {/* Right Controls: Preview badge + Fullscreen + Theme + 4D Pocket */}
              <div className="app-header-actions flex shrink-0 items-center gap-1.5">
                {demoMode && (
                  <span className="hidden items-center gap-1.5 sm:inline-flex">
                    <a
                      href="/?demo=diagrams"
                      title="Open the figure gallery — every diagram type, rendered"
                      className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors hover:bg-[var(--bg-hover)]"
                      style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
                    >
                      Figure gallery
                    </a>
                    <a
                      href="/?demo=live"
                      title="Exit the demo and open the real workspace"
                      className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors hover:bg-[var(--bg-hover)]"
                      style={{ borderColor: "var(--border-subtle)", color: "var(--accent-text)" }}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      UI Preview · Exit
                    </a>
                  </span>
                )}
                {canFullscreen && (
                  <button
                    type="button"
                    onClick={() => void toggleFullscreen()}
                    title={isFullscreen ? "Exit full screen" : "Enter full screen"}
                    aria-label={isFullscreen ? "Exit full screen" : "Enter full screen"}
                    className="hidden h-9 w-9 items-center justify-center rounded-xl transition-colors hover:bg-[var(--bg-hover)] sm:inline-flex"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    updateSettings({
                      theme: settings.theme === "starlight-dark" ? "doraemon-sky" : "starlight-dark",
                    })
                  }
                  title="Toggle Daylight / Night mode"
                  aria-label="Toggle dark mode"
                  className="app-icon-button app-theme-button icon-btn inline-flex h-9 w-9 rounded-xl"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {settings.theme === "starlight-dark" ? <Sun size={16} /> : <Moon size={16} />}
                </button>

                <button
                  type="button"
                  onClick={() => setPocketOpen((v) => !v)}
                  title="4D Pocket: Memory & Course Notes (⌘J)"
                  aria-label="4D Pocket"
                  aria-expanded={pocketOpen}
                  className="app-pocket-button inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-[12px] font-semibold transition-all hover:-translate-y-px"
                  style={
                    pocketOpen
                      ? {
                          background: "var(--primary-button-bg)",
                          borderColor: "transparent",
                          color: "var(--primary-button-text)",
                          boxShadow: "0 8px 18px -8px var(--glow)",
                        }
                      : {
                          background: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }
                  }
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M 3 8 H 21 A 9 9 0 0 1 3 8 Z" />
                  </svg>
                  <span className="app-pocket-label">4D Pocket</span>
                  {(sources.length > 0 || memory.length > 0) && !pocketOpen && (
                    <span
                      className="app-pocket-count ml-0.5 rounded-full px-1.5 py-0.2 text-[10px] font-bold"
                      style={{ background: "var(--dora-blue-soft)", color: "var(--accent-text)" }}
                    >
                      {sources.length + memory.length}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </header>

          {/* Main Full-Bleed Stage */}
          <div className="app-stage-body relative flex min-h-0 flex-1 flex-col">
            <div
              ref={scrollerRef}
              onScroll={() => {
                const el = scrollerRef.current;
                if (!el) return;
                const nearEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
                setAtBottom(nearEnd);
                setScrolled(el.scrollTop > 8);
              }}
              className="app-scroller flex-1 overflow-y-auto"
              style={{
                paddingLeft: sidebarOpen ? undefined : "var(--safe-left)",
                paddingRight: pocketOpen ? undefined : "var(--safe-right)",
              }}
            >
              {isNewChat ? (
                /* ==================== FULL-SCREEN NEW CHAT STAGE ==================== */
                <div className="starter-stage mx-auto flex min-h-full w-full max-w-[52rem] flex-col items-center px-4 py-6 sm:px-6">
                  <div className="starter-character-stage flex items-center justify-center">
                    <DoraemonCharacter
                      mood={liveMood}
                      trackCursor
                      typingFocus={composerFocused && draft.length > 0}
                      size={126}
                    />
                  </div>

                  <div className="starter-copy animate-[stageRise_0.45s_cubic-bezier(0.22,1,0.36,1)] text-center">
                    <p className="starter-kicker">Your learning companion</p>
                    <h1
                      className="starter-title"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {settings.displayName ? (
                        <>
                          Hi {settings.displayName.split(" ")[0]},{" "}
                          <span className="starter-title-accent">
                            what shall we discover today?
                          </span>
                        </>
                      ) : (
                        <>
                          What shall we{" "}
                          <span className="starter-title-accent">discover today?</span>
                        </>
                      )}
                    </h1>
                    <p
                      className="mx-auto max-w-lg text-pretty"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Ask anything — or drop your course notes and I&apos;ll teach from them.
                    </p>
                  </div>

                  {/* Landing Composer */}
                  <div className="starter-composer animate-[stageRise_0.52s_cubic-bezier(0.22,1,0.36,1)]">
                    <Composer
                      value={draft}
                      onChange={setDraft}
                      onSend={() => void sendMessage()}
                      onStop={() => abortRef.current?.abort()}
                      streaming={streaming}
                      mode={mode}
                      onModeChange={setMode}
                      attachments={attachments}
                      onAttachmentsChange={setAttachments}
                      onFocusChange={setComposerFocused}
                    />
                  </div>

                  {!hasActiveKey && !demoMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setModelPickerNotice(null);
                        setModelPickerOpen(true);
                      }}
                      className="starter-setup inline-flex max-w-full items-center gap-2"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <KeyRound size={13} style={{ color: "var(--accent-text)" }} />
                      <span className="min-w-0 truncate">Set up your AI model</span>
                    </button>
                  )}

                  <div className="mt-7 flex w-full items-center justify-between px-1">
                    <span className="ui-section-label" style={{ color: "var(--text-muted)" }}>
                      Start with a question
                    </span>
                  </div>

                  <div className="starter-card-grid mt-3 grid w-full animate-[stageRise_0.6s_cubic-bezier(0.22,1,0.36,1)] grid-cols-1 min-[360px]:grid-cols-2">
                    {STARTER_CARDS.map((card) => (
                      <button
                        key={card.title}
                        type="button"
                        onClick={() => {
                          setMode(card.mode);
                          void sendMessage(card.prompt, card.mode);
                        }}
                        className="starter-card group flex items-start gap-3 text-left"
                        style={{
                          background: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <span className="starter-card-icon mt-0.5 inline-flex shrink-0 items-center justify-center">
                          {card.icon}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className="line-clamp-2 text-[13px] font-semibold leading-snug sm:text-[14px]"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {card.title}
                          </span>
                          <span
                            className="starter-card-subtitle mt-1 line-clamp-2 text-[11.5px] leading-relaxed sm:text-[12px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {card.subtitle}
                          </span>
                        </span>
                        <ArrowUpRight
                          size={14}
                          className="starter-card-arrow mt-1 shrink-0"
                          style={{ color: "var(--text-muted)" }}
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                /* ==================== ACTIVE CONVERSATION THREAD (ZERO LAYOUT SHIFT!) ==================== */
                <div className="app-thread mx-auto w-full space-y-7">
                  {messages.map((m, idx) => {
                    const isUser = m.role === "user";
                    const isLastAssistant = !isUser && idx === messages.length - 1;

                    if (isUser) {
                      const lineCount = m.content.split("\n").length;
                      const isLongPrompt = m.content.length > 420 || lineCount > 8;
                      const isPromptOpen = expandedPrompts.has(m.id);

                      return (
                        <div key={m.id} className="group flex flex-col items-end animate-message-in">
                          <div
                            className="user-message-bubble relative max-w-[85%] px-4 py-3 text-[15px] leading-[1.65] select-text sm:max-w-[76%]"
                            style={{
                              background: "var(--bubble-user)",
                            }}
                          >
                            <p
                              className={cn(
                                "whitespace-pre-wrap",
                                isLongPrompt && !isPromptOpen && "prompt-clamped"
                              )}
                            >
                              {m.content}
                            </p>
                            {isLongPrompt && !isPromptOpen && (
                              <span className="prompt-fade" aria-hidden="true" />
                            )}
                            {m.attachments && m.attachments.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-2">
                                {m.attachments.map((att) =>
                                  att.dataUrl ? (
                                    <img
                                      key={att.id}
                                      src={att.dataUrl}
                                      alt={att.name}
                                      className="h-24 rounded-xl object-cover"
                                    />
                                  ) : (
                                    <span
                                      key={att.id}
                                      className="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11.5px]"
                                      style={{
                                        background: "var(--bg-elevated)",
                                        borderColor: "var(--border-subtle)",
                                        color: "var(--text-primary)",
                                      }}
                                    >
                                      <FileText size={11} style={{ color: "var(--text-muted)" }} />
                                      {att.name}
                                    </span>
                                  )
                                )}
                              </div>
                            )}
                          </div>

                          {/* Your own words are copyable too — and reusable as the next prompt. */}
                          <div className="user-message-actions mt-1.5 flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={async () => {
                                await navigator.clipboard.writeText(m.content).catch(() => {});
                                setCopiedId(m.id);
                                setTimeout(() => setCopiedId(null), 1500);
                              }}
                              title="Copy my prompt"
                              aria-label="Copy my prompt"
                              className="icon-btn h-7 w-7 rounded-lg"
                            >
                              {copiedId === m.id ? (
                                <Check size={12.5} className="text-emerald-500" />
                              ) : (
                                <Copy size={12.5} />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDraft(m.content);
                                composerSurfaceRef.current?.querySelector("textarea")?.focus();
                              }}
                              title="Use this prompt again"
                              aria-label="Use this prompt again"
                              className="icon-btn h-7 w-7 rounded-lg"
                            >
                              <Repeat2 size={12.5} />
                            </button>
                            {isLongPrompt && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedPrompts((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(m.id)) next.delete(m.id);
                                    else next.add(m.id);
                                    return next;
                                  })
                                }
                                className="user-prompt-toggle ml-1 inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-semibold"
                              >
                                {isPromptOpen ? (
                                  <>
                                    <ChevronUp size={12} />
                                    Show less
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown size={12} />
                                    Show full prompt
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={m.id} className="group animate-message-in">
                        {/* Name-first header keeps the answer on the full chat width. */}
                        <div className="mb-3 flex items-center gap-2.5">
                          <span className="assistant-avatar" aria-hidden="true">
                            <DoraemonCharacter avatarOnly size={22} />
                          </span>
                          <span className="text-[14px] font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
                            Doraemon
                          </span>
                          <span
                            className="rounded-full px-2 py-0.5 text-[9.5px] font-bold tracking-wider uppercase"
                            style={{ background: "var(--dora-blue-soft)", color: "var(--accent-text)" }}
                          >
                            AI
                          </span>
                        </div>
                        <div className="assistant-message-content">
                          {m.error ? (
                            <div
                              className="rounded-[14px] border border-red-500/25 bg-red-500/[0.06] p-4 text-[13px] shadow-[var(--shadow-card)]"
                              role="alert"
                            >
                              <div className="flex items-center gap-2">
                                <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-red-500/10 text-red-500">
                                  <RefreshCw size={14} />
                                </span>
                                <p className="font-extrabold text-red-500">I couldn&apos;t complete that reply</p>
                              </div>
                              <p className="mt-2 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                                {m.error}
                              </p>
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void sendMessage(undefined, mode, true)}
                                  className="btn-ghost inline-flex items-center gap-1.5 rounded-2xl px-3 py-2 text-[11.5px] font-bold"
                                >
                                  <RefreshCw size={12} /> Try again
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setModelPickerNotice(null);
                                    setModelPickerOpen(true);
                                  }}
                                  className="btn-primary inline-flex items-center gap-1.5 rounded-2xl px-3 py-2 text-[11.5px] font-bold"
                                >
                                  <KeyRound size={12} /> Choose a model
                                </button>
                              </div>
                            </div>
                          ) : m.streaming && !m.content ? (
                            <div
                              className="flex h-[26.5px] items-center gap-1.5"
                              role="status"
                              aria-label="Doraemon is thinking"
                            >
                              <span className="typing-dot" />
                              <span className="typing-dot" />
                              <span className="typing-dot" />
                            </div>
                          ) : (
                            <>
                              <MarkdownLesson
                                content={m.content}
                                streaming={Boolean(m.streaming)}
                                hasSources={sources.length > 0}
                              />
                              {m.streaming && <span className="stream-caret" aria-hidden="true" />}
                            </>
                          )}

                          {m.interrupted && (
                            <div className="interrupted-note mt-3 flex flex-wrap items-center gap-2">
                              <span className="interrupted-badge">
                                <span className="interrupted-dot" aria-hidden="true" />
                                Answer interrupted — the app was in the background
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void sendMessage(
                                    "Continue from exactly where you stopped. Do not repeat anything I have already read.",
                                    mode
                                  )
                                }
                                className="btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] font-semibold"
                              >
                                <Play size={11.5} />
                                Continue
                              </button>
                            </div>
                          )}

                          {!m.streaming && m.content && (
                            <div
                              className="message-actions mt-3 flex flex-wrap items-center gap-1 transition-opacity"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <button
                                type="button"
                                onClick={async () => {
                                  await navigator.clipboard.writeText(m.content).catch(() => {});
                                  setCopiedId(m.id);
                                  setTimeout(() => setCopiedId(null), 1500);
                                }}
                                title="Copy response"
                                aria-label="Copy response"
                                className="icon-btn h-8 w-8 rounded-xl"
                              >
                                {copiedId === m.id ? (
                                  <Check size={13} className="text-emerald-500" />
                                ) : (
                                  <Copy size={13} />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => speakMessage(m)}
                                title="Read aloud"
                                aria-label="Read response aloud"
                                className="icon-btn h-8 w-8 rounded-xl"
                                style={speakingId === m.id ? { color: "var(--accent-text)" } : undefined}
                              >
                                <Volume2 size={13} />
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  const firstSentence =
                                    m.content
                                      .replace(/[#*>`\[\]!]/g, "")
                                      .split(/[.!?\n]/)
                                      .map((s) => s.trim())
                                      .find((s) => s.length > 20) ?? m.content.slice(0, 120);
                                  handleAddMemory("known", firstSentence.slice(0, 180));
                                }}
                                title="Save takeaway to 4D Pocket Memory"
                                aria-label="Save takeaway to 4D Pocket Memory"
                                className="icon-btn h-8 w-8 rounded-xl"
                              >
                                <BookmarkPlus size={13} />
                              </button>

                              {isLastAssistant && (
                                <button
                                  type="button"
                                  onClick={() => void sendMessage(undefined, mode, true)}
                                  title="Regenerate reply"
                                  aria-label="Regenerate reply"
                                  className="icon-btn h-8 w-8 rounded-xl"
                                >
                                  <RefreshCw size={13} />
                                </button>
                              )}

                              {m.stats && (
                                <span
                                  className="message-stats ml-1.5 px-2 py-1 font-mono text-[10.5px]"
                                  style={{ background: "var(--bg-subtle)", color: "var(--text-muted)" }}
                                >
                                  {(m.stats.ms / 1000).toFixed(1)}s · {m.stats.tokens} tok
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Jump to Latest Pill */}
            {!isNewChat && !atBottom && (
              <button
                type="button"
                onClick={() => {
                  setAtBottom(true);
                  scrollerRef.current?.scrollTo({
                    top: scrollerRef.current.scrollHeight,
                    behavior: "smooth",
                  });
                }}
                className="animate-fade-up absolute left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold shadow-[var(--shadow-float)] transition-transform hover:-translate-y-0.5"
                style={{
                  bottom: `calc(${settings.companionEnabled ? "15.5rem" : "9.25rem"} + var(--safe-bottom))`,
                  background: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-primary)",
                }}
              >
                <ArrowDown size={13} />
                <span>Latest</span>
              </button>
            )}

            {/* Bottom Safe-Area Composer Dock */}
            <div
              ref={composerSurfaceRef}
              className={cn("composer-dock relative shrink-0 pt-1", isNewChat && "hidden")}
              style={{
                paddingBottom: "max(0.85rem, calc(var(--safe-bottom) + 0.6rem))",
                /* 1.5rem matches .app-thread's gutters, so the composer and the
                   message column share identical left/right edges at any width. */
                paddingLeft: sidebarOpen ? "1.5rem" : "max(1.5rem, var(--safe-left))",
                paddingRight: pocketOpen ? "1.5rem" : "max(1.5rem, var(--safe-right))",
              }}
            >
              {!isNewChat && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 -top-9 h-9"
                  style={{
                    background:
                      "linear-gradient(to bottom, transparent, var(--bg-canvas))",
                  }}
                />
              )}
              {/* Persistent Doraemon Study Companion Strip in Active Chat — NEVER disappears, ZERO layout shift! */}
              {!isNewChat && settings.companionEnabled && (
                <div
                  className="companion-strip mx-auto mb-2 flex w-full max-w-[46rem] items-center gap-3 border px-3"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="companion-avatar flex shrink-0 items-center justify-center">
                    <DoraemonCharacter
                      mood={awaitingCheckpoint && liveMood === "sitting" ? "waving" : liveMood}
                      trackCursor
                      typingFocus={composerFocused && draft.length > 0}
                      size={48}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-[13px] font-semibold leading-tight"
                      style={{ color: "var(--text-primary)" }}
                      aria-live="polite"
                    >
                      {companionCopy.title}
                    </p>
                    <p
                      className="companion-copy-subtitle truncate text-[12px] leading-tight"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {companionCopy.subtitle}
                    </p>
                  </div>
                </div>
              )}

              <Composer
                compact={!isNewChat}
                value={draft}
                onChange={setDraft}
                onSend={() => void sendMessage()}
                onStop={() => abortRef.current?.abort()}
                streaming={streaming}
                mode={mode}
                onModeChange={setMode}
                attachments={attachments}
                onAttachmentsChange={setAttachments}
                onFocusChange={setComposerFocused}
                placeholder={
                  isNewChat
                    ? "Ask anything, or add your notes…"
                    : awaitingCheckpoint
                    ? "Answer Doraemon's check above, or say 'continue'…"
                    : "Reply to Doraemon or ask a follow-up…"
                }
              />
            </div>
          </div>
        </main>

        {/* Right-Hand 4D Pocket Drawer (Memory & Course Notes + Local JSON Backup) */}
        <PocketDrawer
          open={pocketOpen}
          tab={pocketTab}
          onTabChange={setPocketTab}
          onClose={() => setPocketOpen(false)}
          settings={settings}
          onUpdateSettings={updateSettings}
          onOpenModelPicker={() => {
            setModelPickerNotice(null);
            setModelPickerOpen(true);
          }}
          memory={memory}
          onAddMemory={handleAddMemory}
          onToggleMemorySettled={handleToggleMemorySettled}
          onDeleteMemory={handleDeleteMemory}
          onPracticeMemory={(item) => {
            setPocketOpen(false);
            setMode("understanding");
            void sendMessage(
              `Quiz me with one thoughtful intuition question on: "${item.text}"`,
              "understanding"
            );
          }}
          sources={sources}
          onAddSource={handleAddSource}
          onDeleteSource={handleDeleteSource}
          onExportBackup={handleExportBackup}
          onImportBackup={(file) => void handleImportBackup(file)}
        />

        {/* Unified "Pick a Model -> Enter API Key -> Fetch Live Models" Modal */}
        <ModelPickerModal
          open={modelPickerOpen}
          onClose={() => {
            setModelPickerOpen(false);
            setModelPickerNotice(null);
            pendingSendRef.current = null;
          }}
          settings={settings}
          onSettingsUpdated={(next) => setSettings(next)}
          onUpdateSettings={updateSettings}
          promptNotice={modelPickerNotice}
          onReady={() => {
            const pending = pendingSendRef.current;
            pendingSendRef.current = null;
            setModelPickerNotice(null);
            if (pending?.prompt) {
              setTimeout(() => {
                void sendMessage(pending.prompt, pending.mode, false, true);
              }, 30);
            }
          }}
        />

        {/* Subtle Floating Toast (Kept clear of bottom system bar) */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="app-toast animate-toast-in pointer-events-none fixed left-1/2 z-[60] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl border px-4 py-2.5 text-center text-[12.5px] font-semibold shadow-[var(--shadow-float)]"
            style={{
              top: "calc(var(--safe-top) + 4.75rem)",
              background: "color-mix(in srgb, var(--bg-elevated) 94%, transparent)",
              borderColor: "var(--border-strong)",
              color: "var(--text-primary)",
            }}
          >
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}
