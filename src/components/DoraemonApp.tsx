"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { getProvider } from "@/lib/providers";
import type {
  AttachmentItem,
  ChatMessage,
  DoraemonMood,
  MemoryItem,
  MemoryKind,
  SourceDocument,
  StudyMode,
  StudySummary,
  ThemeId,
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

const DEFAULT_SETTINGS: WorkspaceSettings = {
  displayName: "",
  theme: "doraemon-sky",
  providerId: "gemini",
  modelId: "gemini-2.5-flash",
  companionEnabled: true,
  customBaseUrl: "",
  configuredProviders: {},
  fetchedModels: {},
};

export function DoraemonApp() {
  const [booting, setBooting] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [pocketOpen, setPocketOpen] = useState(false);
  const [pocketTab, setPocketTab] = useState<PocketTab>("memory");
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [modelPickerNotice, setModelPickerNotice] = useState<string | null>(null);

  // Workspace Data
  const [settings, setSettings] = useState<WorkspaceSettings>(DEFAULT_SETTINGS);
  const [studies, setStudies] = useState<StudySummary[]>([]);
  const [activeStudyId, setActiveStudyId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sources, setSources] = useState<SourceDocument[]>([]);
  const [memory, setMemory] = useState<MemoryItem[]>([]);

  // Composer & Streaming State (Default to Deep concepts / first-principles tutor!)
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
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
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

  const refreshWorkspace = useCallback(async () => {
    try {
      const res = await fetch("/api/workspace", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data.settings) setSettings(data.settings);
      if (Array.isArray(data.studies)) setStudies(data.studies);
      if (Array.isArray(data.memory)) setMemory(data.memory);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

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

  // Track Fullscreen API capability & state (keeping navigationUI visible so buttons never hit system bars)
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
      // ignore if disallowed by host frame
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

  const updateSettings = useCallback(async (patch: Record<string, unknown>) => {
    setSettings((prev) => ({
      ...prev,
      ...(typeof patch.theme === "string" ? { theme: patch.theme as ThemeId } : {}),
      ...(typeof patch.providerId === "string" ? { providerId: patch.providerId } : {}),
      ...(typeof patch.modelId === "string" ? { modelId: patch.modelId } : {}),
      ...(typeof patch.displayName === "string" ? { displayName: patch.displayName } : {}),
      ...(typeof patch.customBaseUrl === "string" ? { customBaseUrl: patch.customBaseUrl } : {}),
    }));

    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.settings) setSettings(data.settings);
      }
    } catch {
      // ignore
    }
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

  const handleSelectStudy = useCallback(async (id: string) => {
    abortRef.current?.abort();
    setActiveStudyId(id);
    setAtBottom(true);
    setJustCelebrated(false);
    try {
      const res = await fetch(`/api/studies/${id}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data.study) {
        setMessages(data.study.messages ?? []);
        setSources(data.study.sources ?? []);
        setMode(data.study.mode ?? "understanding");
      }
    } catch {
      // ignore
    }
  }, []);

  const handleTogglePin = async (id: string, nextPinned: boolean) => {
    setStudies((prev) =>
      [...prev.map((s) => (s.id === id ? { ...s, pinned: nextPinned } : s))].sort(
        (a, b) => Number(b.pinned) - Number(a.pinned)
      )
    );
    await fetch(`/api/studies/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pinned: nextPinned }),
    });
  };

  const handleRenameStudy = async (id: string, title: string) => {
    setStudies((prev) => prev.map((s) => (s.id === id ? { ...s, title } : s)));
    await fetch(`/api/studies/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    });
  };

  const handleDeleteStudy = async (id: string) => {
    setStudies((prev) => prev.filter((s) => s.id !== id));
    if (activeStudyId === id) {
      handleNewChat();
    }
    await fetch(`/api/studies/${id}`, { method: "DELETE" });
  };

  const sendMessage = useCallback(
    async (
      overridePrompt?: string,
      overrideMode?: StudyMode,
      isRegenerate = false,
      bypassClientKeyCheck = false
    ) => {
      const text = (overridePrompt ?? draft).trim();
      const effectiveMode = overrideMode ?? mode;

      if ((!text && attachments.length === 0 && !isRegenerate) || streaming) return;

      if (!bypassClientKeyCheck && !hasActiveKey) {
        if (!isRegenerate) {
          pendingSendRef.current = { prompt: text, mode: effectiveMode };
          if (overridePrompt) setDraft(overridePrompt);
        }
        setModelPickerNotice("Pick a model and enter your API key — your message will send right away.");
        setModelPickerOpen(true);
        return;
      }

      const currentAtts = isRegenerate ? [] : [...attachments];
      if (!isRegenerate) {
        setDraft("");
        setAttachments([]);
      }

      setStreaming(true);
      setStreamingPhase("thinking");
      setJustCelebrated(false);
      setAtBottom(true);

      const tempUserId = uid("local_u");
      const tempAssistantId = uid("local_a");
      const nowIso = new Date().toISOString();

      if (isRegenerate) {
        setMessages((prev) => {
          const copy = [...prev];
          if (copy.length > 0 && copy[copy.length - 1].role === "assistant") {
            copy.pop();
          }
          return [
            ...copy,
            {
              id: tempAssistantId,
              studyId: activeStudyId || "",
              role: "assistant",
              content: "",
              model: settings.modelId,
              attachments: [],
              stats: null,
              createdAt: nowIso,
              streaming: true,
            },
          ];
        });
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: tempUserId,
            studyId: activeStudyId || "",
            role: "user",
            content: text,
            model: settings.modelId,
            attachments: currentAtts,
            stats: null,
            createdAt: nowIso,
          },
          {
            id: tempAssistantId,
            studyId: activeStudyId || "",
            role: "assistant",
            content: "",
            model: settings.modelId,
            attachments: [],
            stats: null,
            createdAt: nowIso,
            streaming: true,
          },
        ]);
      }

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            studyId: activeStudyId,
            content: text,
            mode: effectiveMode,
            attachments: currentAtts,
            regenerate: isRegenerate,
          }),
        });

        if (res.status === 401) {
          const errJson = await res.json().catch(() => ({}));
          setMessages((prev) => prev.filter((m) => m.id !== tempUserId && m.id !== tempAssistantId));
          setDraft(text);
          pendingSendRef.current = { prompt: text, mode: effectiveMode };
          setModelPickerNotice(errJson.error || "Enter your API key to start chatting.");
          setModelPickerOpen(true);
          return;
        }

        if (!res.ok || !res.body) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || "Could not connect to AI provider.");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";

          for (const frame of frames) {
            const line = frame.split("\n").find((l) => l.startsWith("data:"));
            if (!line) continue;
            const payload = JSON.parse(line.slice(5).trim());

            if (payload.type === "meta") {
              if (payload.studyId) {
                setActiveStudyId(payload.studyId);
              }
            } else if (payload.type === "delta") {
              setStreamingPhase("writing");
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId ? { ...m, content: m.content + payload.text } : m
                )
              );
            } else if (payload.type === "done") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId
                    ? { ...payload.assistantMessage, streaming: false }
                    : m
                )
              );
              setJustCelebrated(true);
              setTimeout(() => setJustCelebrated(false), 2600);
              void refreshWorkspace();
            } else if (payload.type === "error") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId
                    ? { ...m, streaming: false, error: payload.error }
                    : m
                )
              );
            }
          }
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? { ...m, streaming: false, content: m.content || "*Stopped.*" }
                : m
            )
          );
        } else {
          const msg = err instanceof Error ? err.message : "Stream interrupted";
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
    [activeStudyId, attachments, draft, hasActiveKey, mode, refreshWorkspace, settings.modelId, streaming]
  );

  const handleAddMemory = async (kind: MemoryKind, text: string) => {
    const res = await fetch("/api/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studyId: activeStudyId, kind, text }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.item) setMemory((prev) => [data.item, ...prev]);
      showToast("Saved to 4D Pocket Memory!");
    }
  };

  const handleToggleMemorySettled = async (id: string, settled: boolean) => {
    setMemory((prev) => prev.map((m) => (m.id === id ? { ...m, settled } : m)));
    await fetch("/api/memory", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, settled, markReviewed: true }),
    });
  };

  const handleDeleteMemory = async (id: string) => {
    setMemory((prev) => prev.filter((m) => m.id !== id));
    await fetch(`/api/memory?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  };

  const handleAddSource = async (title: string, content: string) => {
    let targetStudyId = activeStudyId;
    if (!targetStudyId) {
      const createRes = await fetch("/api/studies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, topic: title, mode }),
      });
      if (!createRes.ok) return;
      const created = await createRes.json();
      targetStudyId = created.study.id;
      setActiveStudyId(targetStudyId);
      void refreshWorkspace();
    }

    const res = await fetch(`/api/studies/${targetStudyId}/sources`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, content }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.source) setSources((prev) => [data.source, ...prev]);
      showToast(`Attached "${title}" to this study!`);
    }
  };

  const handleDeleteSource = async (sourceId: string) => {
    if (!activeStudyId) return;
    setSources((prev) => prev.filter((s) => s.id !== sourceId));
    await fetch(`/api/studies/${activeStudyId}/sources?sourceId=${encodeURIComponent(sourceId)}`, {
      method: "DELETE",
    });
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
      style={activeTheme.vars as React.CSSProperties}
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
          onSelectStudy={(id) => void handleSelectStudy(id)}
          onNewChat={handleNewChat}
          onTogglePin={(id, p) => void handleTogglePin(id, p)}
          onRenameStudy={(id, t) => void handleRenameStudy(id, t)}
          onDeleteStudy={(id) => void handleDeleteStudy(id)}
          theme={settings.theme}
          onChangeTheme={(t) => void updateSettings({ theme: t })}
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
            className="relative z-20 shrink-0"
            style={{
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

              {/* Right Controls: Fullscreen (when supported) + Dark Mode + 4D Pocket */}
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
                    void updateSettings({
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
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[12.5px] font-semibold transition-all"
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
                          setSpeechBubble(line);
                          setTimeout(() => {
                            setSpeechBubble((cur) => (cur === line ? null : cur));
                          }, 2800);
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
                          setSpeechBubble(line);
                          setTimeout(() => {
                            setSpeechBubble((cur) => (cur === line ? null : cur));
                          }, 2800);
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
                  </div>

                  {/* Desktop Centered Composer (on mobile, Composer docks cleanly at bottom like ChatGPT/Claude apps!) */}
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
                        className="group flex items-start gap-2.5 sm:gap-3 rounded-2xl border px-3 py-2.5 sm:px-4 sm:py-3 text-left transition-all hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
                        style={{
                          background: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <span
                          className="mt-0.5 inline-flex h-6.5 w-6.5 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-xl"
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
                <div className="mx-auto w-full max-w-[49rem] xl:max-w-[51rem] space-y-7 px-4 pt-5 pb-8 sm:px-6">
                  {messages.map((m, idx) => {
                    const isUser = m.role === "user";
                    const isLastAssistant = !isUser && idx === messages.length - 1;

                    if (isUser) {
                      return (
                        <div key={m.id} className="group flex flex-col items-end">
                          <div
                            className="max-w-[85%] rounded-3xl px-4.5 py-3 text-[15px] leading-[1.65] sm:max-w-[78%]"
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
                                    // eslint-disable-next-line @next/next/no-img-element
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
                      <div key={m.id} className="group flex items-start gap-3.5">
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
                            /* Inline zero-shift thinking indicator at exact first-line height */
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
                              className="mt-2.5 flex flex-wrap items-center gap-1 opacity-80 transition-opacity group-hover:opacity-100"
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
                                  void handleAddMemory("known", firstSentence.slice(0, 180));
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

            {/* Bottom Safe-Area Composer Dock (Always docked on mobile like ChatGPT/Claude; docked in Active Chat on desktop) */}
            <div
              className={cn("shrink-0 pt-1", isNewChat && "md:hidden")}
              style={{
                paddingBottom: "max(0.85rem, calc(var(--safe-bottom) + 0.6rem))",
                paddingLeft: sidebarOpen ? "0.75rem" : "max(0.75rem, var(--safe-left))",
                paddingRight: pocketOpen ? "0.75rem" : "max(0.75rem, var(--safe-right))",
              }}
            >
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

        {/* Right-Hand 4D Pocket Drawer (Memory & Course Notes) */}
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
              }, 40);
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
