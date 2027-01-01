import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowDown,
  BookmarkPlus,
  Check,
  ChevronDown,
  Compass,
  Copy,
  Code2,
  KeyRound,
  Maximize2,
  Minimize2,
  Moon,
  Orbit,
  PanelLeft,
  RefreshCw,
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
import { getTheme } from "@/lib/themes";
import { buildDoraemonSystemPrompt, getProvider } from "@/lib/providers";
import { streamDirectAiChat } from "@/lib/clientAi";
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

const STARTER_CARDS = [
  {
    title: "Intuition behind derivatives",
    subtitle: "Deep concepts · From first principles",
    prompt: "Teach me derivatives from first principles — start with why we need them before any formulas.",
    mode: "understanding" as StudyMode,
    icon: <TrendingUp size={15} style={{ color: "#f59e0b" }} />,
  },
  {
    title: "Why orbits never fall",
    subtitle: "Deep concepts · Physics intuition",
    prompt: "Teach me from first principles why satellites and astronauts stay in orbit instead of falling straight down.",
    mode: "understanding" as StudyMode,
    icon: <Orbit size={15} style={{ color: "#ec4899" }} />,
  },
  {
    title: "Why is the sky blue?",
    subtitle: "Direct answers · Clear & concise",
    prompt: "Why is the daytime sky blue and crimson-orange at sunset?",
    mode: "chat" as StudyMode,
    icon: <Compass size={15} style={{ color: "#009fe8" }} />,
  },
  {
    title: "How recursion works in memory",
    subtitle: "Deep concepts · Call stack intuition",
    prompt: "Help me truly understand recursion and the call stack from first principles.",
    mode: "understanding" as StudyMode,
    icon: <Code2 size={15} style={{ color: "#10b981" }} />,
  },
];

const PET_LINES = [
  "One small step at a time — we've got this!",
  "Deep concepts builds from why → intuition → formalism!",
  "Attach your course notes anytime and I'll match your exact notation!",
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

export function DoraemonApp() {
  const initialData = useMemo(() => loadLocalWorkspace(), []);

  const [booting, setBooting] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  const [pocketOpen, setPocketOpen] = useState(false);
  const [pocketTab, setPocketTab] = useState<PocketTab>("memory");
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [modelPickerNotice, setModelPickerNotice] = useState<string | null>(null);

  // LocalStorage-Backed Workspace State
  const [settings, setSettings] = useState<WorkspaceSettings>(initialData.settings);
  const [studies, setStudies] = useState<StudySummary[]>(initialData.studies);
  const [activeStudyId, setActiveStudyId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sources, setSources] = useState<SourceDocument[]>([]);
  const [memory, setMemory] = useState<MemoryItem[]>(initialData.memory);

  // Composer & Streaming State
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState<StudyMode>("understanding");
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [composerFocused, setComposerFocused] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [streamingPhase, setStreamingPhase] = useState<"thinking" | "writing" | null>(null);
  const [justCelebrated, setJustCelebrated] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const pendingSendRef = useRef<{ prompt: string; mode: StudyMode } | null>(null);

  // Automatic Context-Driven Doraemon Companion State
  const [greetingWave, setGreetingWave] = useState(false);
  const [idleSleepy, setIdleSleepy] = useState(false);
  const [speechBubble, setSpeechBubble] = useState<string | null>(null);
  const [petIdx, setPetIdx] = useState(0);
  const speechBubbleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showSpeechBubble = useCallback((line: string) => {
    if (speechBubbleTimerRef.current) clearTimeout(speechBubbleTimerRef.current);
    setSpeechBubble(line);
    speechBubbleTimerRef.current = setTimeout(() => {
      setSpeechBubble((cur) => (cur === line ? null : cur));
    }, 2800);
  }, []);

  // Scroll, Fullscreen & Toast State
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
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
    const fresh = loadLocalWorkspace();
    setSettings(fresh.settings);
    setStudies(fresh.studies);
    setMemory(fresh.memory);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (el && atBottom) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, atBottom]);

  const activeTheme = useMemo(() => getTheme(settings.theme), [settings.theme]);

  // Sync OS status/navigation bar theme-color & document canvas edge-to-edge
  useEffect(() => {
    if (typeof document === "undefined") return;
    const canvasColor = activeTheme.vars["--bg-canvas"];
    document.documentElement.style.backgroundColor = canvasColor;
    document.body.style.backgroundColor = canvasColor;

    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", canvasColor);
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
  const hasActiveKey = Boolean(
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
    const next = saveLocalSettings(patch);
    setSettings(next);
  }, []);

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

    const detail = getLocalStudyDetail(id);
    if (detail) {
      setMessages(detail.messages ?? []);
      setSources(detail.sources ?? []);
      setMode(detail.mode ?? "understanding");
    }
  }, []);

  const handleTogglePin = (id: string, nextPinned: boolean) => {
    setStudies(updateLocalStudy(id, { pinned: nextPinned }));
  };

  const handleRenameStudy = (id: string, title: string) => {
    setStudies(updateLocalStudy(id, { title }));
  };

  const handleDeleteStudy = (id: string) => {
    const nextList = deleteLocalStudy(id);
    setStudies(nextList);
    setMemory(loadLocalWorkspace().memory);
    if (activeStudyId === id) {
      handleNewChat();
    }
  };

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

      // Read freshest settings & key directly from localStorage so post-modal auto-send always sees newly saved keys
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
        setStreaming(false);
        setStreamingPhase(null);
      }
    },
    [activeStudyId, attachments, draft, mode, streaming, syncFromStorage]
  );

  // LocalStorage Memory & Course Notes Handlers
  const handleAddMemory = (kind: MemoryKind, text: string) => {
    const item = addLocalMemoryItem({ studyId: activeStudyId, kind, text });
    setMemory((prev) => [item, ...prev]);
    showToast("Saved to 4D Pocket Memory!");
  };

  const handleToggleMemorySettled = (id: string, settled: boolean) => {
    updateLocalMemoryItem(id, { settled, markReviewed: true });
    setMemory((prev) => prev.map((m) => (m.id === id ? { ...m, settled } : m)));
  };

  const handleDeleteMemory = (id: string) => {
    deleteLocalMemoryItem(id);
    setMemory((prev) => prev.filter((m) => m.id !== id));
  };

  const handleAddSource = (title: string, content: string) => {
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
    deleteLocalSourceDoc(activeStudyId, sourceId);
    setSources((prev) => prev.filter((s) => s.id !== sourceId));
    setStudies(loadLocalWorkspace().studies);
  };

  const handleExportBackup = () => {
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
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speakingId === m.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const clean = m.content
      .replace(/```[\s\S]*?```/g, " figure ")
      .replace(/\[!\w+\]/g, "")
      .replace(/[$#*>`]/g, "");
    const utter = new SpeechSynthesisUtterance(clean);
    utter.rate = 0.98;
    utter.onend = () => setSpeakingId(null);
    window.speechSynthesis.speak(utter);
    setSpeakingId(m.id);
  };

  const activeStudyTitle = useMemo(
    () => studies.find((s) => s.id === activeStudyId)?.title ?? "",
    [studies, activeStudyId]
  );

  const isNewChat = messages.length === 0;

  return (
    <div
      style={activeTheme.vars as CSSProperties}
      className="fixed inset-0 flex h-dvh w-screen overflow-hidden antialiased transition-colors duration-200"
    >
      <div
        className="flex h-full w-full overflow-hidden"
        style={{
          background: "var(--bg-canvas)",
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
        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Minimalist ChatGPT / Claude Top Bar — Background extends behind status bar, buttons safely inset */}
          <header
            className="relative z-20 shrink-0 border-b"
            style={{
              borderColor: "var(--border-subtle)",
              background: "color-mix(in srgb, var(--bg-canvas) 84%, transparent)",
              backdropFilter: "blur(12px)",
              WebkitBackdropFilter: "blur(12px)",
              paddingTop: "var(--safe-top)",
              paddingLeft: sidebarOpen ? undefined : "var(--safe-left)",
              paddingRight: pocketOpen ? undefined : "var(--safe-right)",
            }}
          >
            <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-1.5">
                {!sidebarOpen && (
                  <button
                    type="button"
                    onClick={() => setSidebarOpen(true)}
                    title="Open sidebar (⌘B)"
                    aria-label="Open sidebar"
                    className="rounded-xl p-2 transition-colors hover:bg-[var(--bg-hover)]"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <PanelLeft size={18} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setModelPickerNotice(null);
                    setModelPickerOpen(true);
                  }}
                  title="Switch AI model or configure API key (⌘K)"
                  className="inline-flex max-w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-[14px] font-semibold transition-colors hover:bg-[var(--bg-hover)]"
                  style={{ color: "var(--text-primary)" }}
                >
                  <span
                    className={cn(
                      "h-2 w-2 shrink-0 rounded-full",
                      hasActiveKey ? "bg-emerald-500" : "bg-amber-500"
                    )}
                  />
                  <span className="truncate">{activeModelLabel}</span>
                  {!hasActiveKey && (
                    <span
                      className="hidden sm:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                      style={{
                        background: "var(--dora-blue-soft)",
                        color: "var(--dora-blue)",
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
                    className="hidden max-w-[260px] truncate text-[13px] lg:inline"
                    style={{ color: "var(--text-muted)" }}
                  >
                    · {activeStudyTitle}
                  </span>
                )}
              </div>

              {/* Right Controls: Fullscreen + Dark Mode + 4D Pocket */}
              <div className="flex items-center gap-1.5">
                {canFullscreen && (
                  <button
                    type="button"
                    onClick={() => void toggleFullscreen()}
                    title={isFullscreen ? "Exit full screen" : "Enter full screen"}
                    aria-label={isFullscreen ? "Exit full screen" : "Enter full screen"}
                    className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-[var(--bg-hover)]"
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
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-[var(--bg-hover)]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {settings.theme === "starlight-dark" ? <Sun size={16} /> : <Moon size={16} />}
                </button>

                <button
                  type="button"
                  onClick={() => setPocketOpen((v) => !v)}
                  title="4D Pocket: Memory & Course Notes (⌘J)"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[12.5px] font-semibold transition-all"
                  style={
                    pocketOpen
                      ? {
                          background: "var(--dora-blue)",
                          borderColor: "var(--dora-blue)",
                          color: "#ffffff",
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
                  <span>4D Pocket</span>
                  {(sources.length > 0 || memory.length > 0) && !pocketOpen && (
                    <span
                      className="ml-0.5 rounded-full px-1.5 py-0.2 text-[10px] font-bold text-white"
                      style={{ background: "var(--dora-blue)" }}
                    >
                      {sources.length + memory.length}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </header>

          {/* Main Full-Bleed Stage */}
          <div className="relative flex min-h-0 flex-1 flex-col">
            <div
              ref={scrollerRef}
              onScroll={() => {
                const el = scrollerRef.current;
                if (!el) return;
                const nearEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
                setAtBottom(nearEnd);
              }}
              className="flex-1 overflow-y-auto"
              style={{
                paddingLeft: sidebarOpen ? undefined : "var(--safe-left)",
                paddingRight: pocketOpen ? undefined : "var(--safe-right)",
              }}
            >
              {isNewChat ? (
                /* ==================== FULL-SCREEN NEW CHAT STAGE ==================== */
                <div className="mx-auto flex min-h-full w-full max-w-[51rem] flex-col items-center justify-center px-4 py-4 sm:px-6 sm:py-6">
                  <div className="relative flex flex-col items-center">
                    {speechBubble && (
                      <div
                        className="mb-1.5 animate-[fadeUp_0.2s_ease-out] rounded-2xl border px-3.5 py-1.5 text-[12.5px] font-medium shadow-xs"
                        style={{
                          background: "var(--bg-elevated)",
                          borderColor: "var(--border-strong)",
                          color: "var(--text-primary)",
                        }}
                      >
                        {speechBubble}
                      </div>
                    )}

                    <div className="sm:hidden">
                      <DoraemonCharacter
                        mood={liveMood}
                        trackCursor
                        typingFocus={composerFocused && draft.length > 0}
                        interactive
                        onPet={() => {
                          const line = PET_LINES[petIdx % PET_LINES.length];
                          setPetIdx((i) => i + 1);
                          showSpeechBubble(line);
                        }}
                        size={146}
                      />
                    </div>
                    <div className="hidden sm:block">
                      <DoraemonCharacter
                        mood={liveMood}
                        trackCursor
                        typingFocus={composerFocused && draft.length > 0}
                        interactive
                        onPet={() => {
                          const line = PET_LINES[petIdx % PET_LINES.length];
                          setPetIdx((i) => i + 1);
                          showSpeechBubble(line);
                        }}
                        size={178}
                      />
                    </div>
                  </div>

                  <div className="mt-2 mb-4 sm:mb-5 animate-[stageRise_0.45s_cubic-bezier(0.22,1,0.36,1)] text-center">
                    <h1
                      className="text-[22px] font-bold tracking-tight sm:text-[30px]"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {settings.displayName
                        ? `Hi ${settings.displayName.split(" ")[0]}, what shall we discover today?`
                        : "What shall we discover today?"}
                    </h1>
                    <p
                      className="mt-1.5 text-[13.5px] sm:text-[14px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Ask anything — or drop your course notes and I&apos;ll teach from them.
                    </p>
                  </div>

                  {/* Desktop Centered Composer */}
                  <div className="hidden md:block w-full animate-[stageRise_0.52s_cubic-bezier(0.22,1,0.36,1)]">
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

                  {!hasActiveKey && (
                    <button
                      type="button"
                      onClick={() => {
                        setModelPickerNotice(null);
                        setModelPickerOpen(true);
                      }}
                      className="mt-2.5 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <KeyRound size={12.5} style={{ color: "var(--dora-blue)" }} />
                      <span className="truncate">
                        Pick your AI model & connect an API key
                      </span>
                    </button>
                  )}

                  <div className="mt-4 sm:mt-5 grid w-full max-w-[49rem] xl:max-w-[51rem] animate-[stageRise_0.6s_cubic-bezier(0.22,1,0.36,1)] grid-cols-2 gap-2 sm:gap-2.5">
                    {STARTER_CARDS.map((card) => (
                      <button
                        key={card.title}
                        type="button"
                        onClick={() => {
                          setMode(card.mode);
                          void sendMessage(card.prompt, card.mode);
                        }}
                        className="group flex items-start gap-2.5 sm:gap-3 rounded-[20px] border px-3 py-2.5 sm:px-4 sm:py-3 text-left transition-all hover:-translate-y-px hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:shadow-[0_4px_16px_rgba(12,52,88,0.07)]"
                        style={{
                          background: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <span
                          className="mt-0.5 inline-flex h-6.5 w-6.5 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full"
                          style={{ background: "var(--bg-subtle)" }}
                        >
                          {card.icon}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className="block truncate text-[12.5px] sm:text-[13.5px] font-semibold"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {card.title}
                          </span>
                          <span
                            className="block truncate text-[11px] sm:text-[12px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {card.subtitle}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                /* ==================== ACTIVE CONVERSATION THREAD (ZERO LAYOUT SHIFT!) ==================== */
                <div className="mx-auto w-full max-w-[49rem] xl:max-w-[51rem] space-y-8 px-4 pt-6 pb-10 sm:px-6">
                  {messages.map((m, idx) => {
                    const isUser = m.role === "user";
                    const isLastAssistant = !isUser && idx === messages.length - 1;

                    if (isUser) {
                      return (
                        <div key={m.id} className="group flex flex-col items-end animate-[fadeUp_0.3s_ease-out]">
                          <div
                            className="max-w-[85%] rounded-[24px] px-4 py-2.5 text-[15px] leading-[1.6] select-text sm:max-w-[76%]"
                            style={{
                              background: "var(--bg-user-bubble)",
                              color: "var(--text-primary)",
                            }}
                          >
                            <p className="whitespace-pre-wrap">{m.content}</p>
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
                                      className="rounded-lg border px-2 py-1 text-[11.5px]"
                                      style={{
                                        background: "var(--bg-elevated)",
                                        borderColor: "var(--border-subtle)",
                                      }}
                                    >
                                      📄 {att.name}
                                    </span>
                                  )
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={m.id} className="group flex items-start gap-3.5 animate-[fadeUp_0.3s_ease-out]">
                        {/* Fixed-width 32px avatar slot — NEVER changes size, ZERO text shift! */}
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center">
                          <DoraemonCharacter avatarOnly size={30} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex items-center gap-2">
                            <span className="text-[13px] font-bold" style={{ color: "var(--text-primary)" }}>
                              Doraemon
                            </span>
                          </div>

                          {m.error ? (
                            <div className="rounded-2xl border border-red-500/30 bg-red-500/8 p-3.5 text-[13.5px]">
                              <p className="font-semibold text-red-500">Request failed</p>
                              <p className="mt-1" style={{ color: "var(--text-secondary)" }}>
                                {m.error}
                              </p>
                              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void sendMessage(undefined, mode, true)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
                                  style={{ borderColor: "var(--border-subtle)" }}
                                >
                                  <RefreshCw size={12} /> Try again
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setModelPickerNotice(null);
                                    setModelPickerOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-semibold text-white"
                                  style={{ background: "var(--dora-blue)" }}
                                >
                                  <KeyRound size={12} /> Switch Model / Fetch Models
                                </button>
                              </div>
                            </div>
                          ) : m.streaming && !m.content ? (
                            <div
                              className="flex h-[26.5px] items-center gap-1.5"
                              role="status"
                              aria-label="Doraemon is thinking"
                            >
                              <span
                                className="h-2 w-2 animate-bounce rounded-full"
                                style={{ background: "var(--dora-blue)", animationDelay: "0ms" }}
                              />
                              <span
                                className="h-2 w-2 animate-bounce rounded-full"
                                style={{ background: "var(--dora-blue)", animationDelay: "150ms" }}
                              />
                              <span
                                className="h-2 w-2 animate-bounce rounded-full"
                                style={{ background: "var(--dora-blue)", animationDelay: "300ms" }}
                              />
                            </div>
                          ) : (
                            <MarkdownLesson
                              content={m.content}
                              streaming={Boolean(m.streaming)}
                              hasSources={sources.length > 0}
                            />
                          )}

                          {!m.streaming && m.content && (
                            <div
                              className="mt-2.5 flex flex-wrap items-center gap-1 opacity-80 transition-opacity focus-within:opacity-100 group-hover:opacity-100 sm:opacity-0"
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
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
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
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                                style={speakingId === m.id ? { color: "var(--dora-blue)" } : undefined}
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
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                              >
                                <BookmarkPlus size={13} />
                              </button>

                              {isLastAssistant && (
                                <button
                                  type="button"
                                  onClick={() => void sendMessage(undefined, mode, true)}
                                  title="Regenerate reply"
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                                >
                                  <RefreshCw size={13} />
                                </button>
                              )}

                              {m.stats && (
                                <span className="ml-1.5 font-mono text-[11px]">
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
                className="absolute left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] font-medium shadow-md"
                style={{
                  bottom: "calc(9.25rem + var(--safe-bottom))",
                  background: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <ArrowDown size={13} />
                <span>Latest</span>
              </button>
            )}

            {/* Bottom Safe-Area Composer Dock */}
            <div
              className={cn("relative shrink-0 pt-1", isNewChat && "md:hidden")}
              style={{
                paddingBottom: "max(0.85rem, calc(var(--safe-bottom) + 0.6rem))",
                paddingLeft: sidebarOpen ? "0.75rem" : "max(0.75rem, var(--safe-left))",
                paddingRight: pocketOpen ? "0.75rem" : "max(0.75rem, var(--safe-right))",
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
                <div className="mx-auto mb-1.5 flex h-[62px] w-full max-w-[49rem] xl:max-w-[51rem] items-center gap-3 px-2">
                  <div className="flex h-[62px] w-[60px] shrink-0 items-center justify-center">
                    <DoraemonCharacter
                      mood={awaitingCheckpoint && liveMood === "sitting" ? "waving" : liveMood}
                      trackCursor
                      typingFocus={composerFocused && draft.length > 0}
                      interactive
                      size={58}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-[12.5px] font-semibold leading-tight"
                      style={{ color: "var(--text-primary)" }}
                      aria-live="polite"
                    >
                      {companionCopy.title}
                    </p>
                    <p
                      className="truncate text-[11.5px] leading-tight"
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
                    ? "Ask Doraemon anything, or drop your course notes…"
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
            className="pointer-events-none fixed left-1/2 z-50 -translate-x-1/2 rounded-full border px-4 py-2 text-[13px] font-medium shadow-lg"
            style={{
              bottom: "calc(var(--safe-bottom) + 1.5rem)",
              background: "var(--bg-elevated)",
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
