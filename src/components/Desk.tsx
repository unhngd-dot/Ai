import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  Check,
  Copy,
  FileText,
  Menu,
  Palette,
  PanelRight,
  Pencil,
  RefreshCw,
  Trash2,
  Volume2,
} from "lucide-react";
import { ErrorBoundary } from "./ErrorBoundary";
import { CatAvatar, CatMascot } from "./CatMascot";
import { APP_NAME, CAT_NAME, DEEP_MODE_LABEL, DIRECT_MODE_LABEL, INTRO_LINE, INTRO_SUB } from "../lib/brand";
import type { MarginTab } from "./Margin";
import { useStore } from "../lib/store";
import { useAuth } from "../lib/auth";
import { providerById } from "../lib/providers";
import type { ChatMessage } from "../lib/types";
import { cn } from "../utils/cn";
import { Btn, Tag } from "./ui";
import Lesson from "./Lesson";

import { IS_DORAEMON_APP_PREVIEW } from "../lib/previewMode";
import StoryRoom from "./doraemon/StoryRoom";
import CompanionDock from "./doraemon/CompanionDock";

function AccountChip({ onOpenAccount }: { onOpenAccount: () => void }) {
  const a = useAuth();
  if (IS_DORAEMON_APP_PREVIEW) return <span className="dora-local-account">Local preview</span>;
  if (!a.profile)
    return (
      <button
        type="button"
        onClick={onOpenAccount}
        title="Sign in"
        className="story-action story-door-action focus-ring flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-line px-3 text-[12px] text-ink2 transition-colors hover:border-linehard hover:text-ink"
      >
        Sign in
      </button>
    );
  return (
    <button
      type="button"
      onClick={onOpenAccount}
      title={`${a.profile.name}${a.profile.email ? ` · ${a.profile.email}` : ""}`}
      className="focus-ring flex h-8 shrink-0 items-center gap-2 rounded-full border border-line pl-1 pr-2.5 text-[12px] text-ink2 transition-colors hover:border-linehard hover:text-ink sm:flex"
    >
      {a.profile.picture ? (
        <img src={a.profile.picture} alt="" className="h-6 w-6 rounded-full object-cover" />
      ) : (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/12 text-[11px] font-medium text-accent">
          {a.profile.name.slice(0, 1).toUpperCase()}
        </span>
      )}
      <span className="max-w-[10ch] truncate">{a.profile.name.split(" ")[0]}</span>
      {a.syncing && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent2" />}
    </button>
  );
}

/* ============================================================
   One turn on the page
   ============================================================ */
function Turn({ m }: { m: ChatMessage }) {
  const s = useStore();
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(m.content);
  const [speaking, setSpeaking] = useState(false);
  const isUser = m.role === "user";

  const copy = async () => {
    await navigator.clipboard.writeText(m.content).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const speak = () => {
    if (!("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(m.content.replace(/```[\s\S]*?```/g, " figure ").replace(/[$*#>]/g, ""));
    u.rate = 0.98;
    u.onend = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
    setSpeaking(true);
  };

  if (isUser) {
    return (
      <div className="rise group story-user-turn">
        {editing ? (
          <div className="sheet rounded-lg p-3">
            <textarea
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={Math.min(10, draft.split("\n").length + 1)}
              className="thin w-full resize-none bg-transparent text-[15px] leading-relaxed text-ink outline-none"
            />
            <div className="mt-2 flex justify-end gap-1.5">
              <Btn size="sm" variant="quiet" onClick={() => setEditing(false)}>
                Cancel
              </Btn>
              <Btn
                size="sm"
                variant="ink"
                onClick={() => {
                  setEditing(false);
                  s.editMessage(m.id, draft);
                }}
              >
                Resend
              </Btn>
            </div>
          </div>
        ) : (
          <div className="border-l-2 border-linehard pl-4">
            <p className="whitespace-pre-wrap text-[15.5px] leading-[1.7] text-ink">{m.content}</p>
            {!!m.attachments?.length && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {m.attachments.map((a) => (
                  <img key={a.id} src={a.dataUrl} alt={a.name} className="h-24 rounded-md border border-line object-cover" />
                ))}
              </div>
            )}
          </div>
        )}

        {!editing && (
          <div className="mt-1.5 flex items-center gap-0.5 pl-4 opacity-0 transition-opacity group-hover:opacity-100">
            <button type="button" onClick={copy} title="Copy" className="focus-ring rounded p-1.5 text-ink3 hover:text-ink">
              {copied ? <Check size={12} className="text-ok" /> : <Copy size={12} />}
            </button>
            <button
              type="button"
              title="Edit and resend"
              onClick={() => {
                setDraft(m.content);
                setEditing(true);
              }}
              className="focus-ring rounded p-1.5 text-ink3 hover:text-ink"
            >
              <Pencil size={12} />
            </button>
            <button type="button" title="Delete" onClick={() => s.deleteMessage(m.id)} className="focus-ring rounded p-1.5 text-ink3 hover:text-err">
              <Trash2 size={12} />
            </button>
          </div>
        )}
      </div>
    );
  }

  const catMood: "thinking" | "writing" | "happy" | "idle" = m.streaming
    ? m.content
      ? "writing"
      : "thinking"
    : "happy";

  return (
    <div className="rise group story-assistant-turn">
      <div className="mb-2 flex items-center gap-2">
        <CatAvatar size={24} mood={catMood} />
        <span className="smallcaps text-ink3">{CAT_NAME}</span>
        {m.streaming && !m.content && s.settings.appearance?.catEnabled !== false && (
          <span className="flex items-center gap-1.5" aria-label={`${CAT_NAME} is thinking…`}>
            <CatMascot mood="thinking" size={34} />
            <span className="text-[11px] italic text-ink3">Thinking…</span>
          </span>
        )}
        {m.stopped && <Tag tone="ochre">stopped</Tag>}
      </div>

      {m.error ? (
        <div className="rounded-lg border border-err/40 bg-err/5 px-3.5 py-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-err" />
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-err">Request failed</p>
              <p className="mt-1 text-[13px] leading-relaxed text-ink2">{m.error}</p>
              <Btn size="sm" variant="outline" className="mt-2" onClick={s.regenerate}>
                <RefreshCw size={12} /> Try again
              </Btn>
            </div>
          </div>
        </div>
      ) : m.content ? (
        <div className={cn(m.streaming && "caret")}>
          <Lesson text={m.content} showFigures={s.settings.showFigures} streaming={Boolean(m.streaming)} />
        </div>
      ) : (
        !m.streaming && <p className="text-[14px] italic text-ink3">— empty response —</p>
      )}



      {!m.streaming && m.content && (
        <div className="mt-2.5 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <button type="button" onClick={copy} title="Copy" className="focus-ring rounded p-1.5 text-ink3 hover:text-ink">
            {copied ? <Check size={12} className="text-ok" /> : <Copy size={12} />}
          </button>
          <button type="button" title="Read aloud" onClick={speak} className="focus-ring rounded p-1.5 text-ink3 hover:text-ink">
            <Volume2 size={12} className={speaking ? "text-accent2" : ""} />
          </button>
          <button type="button" title="Regenerate" onClick={s.regenerate} className="focus-ring rounded p-1.5 text-ink3 hover:text-ink">
            <RefreshCw size={12} />
          </button>
          <button type="button" title="Delete" onClick={() => s.deleteMessage(m.id)} className="focus-ring rounded p-1.5 text-ink3 hover:text-err">
            <Trash2 size={12} />
          </button>
          {m.stats && (
            <span className="ml-2 font-mono text-[10px] text-ink3">
              {(m.stats.ms / 1000).toFixed(1)}s · {m.stats.tokens} tok
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/* ============================================================
   The desk
   ============================================================ */
export default function Desk({
  onOpenMargin,
  onOpenAppearance,
  marginOpen,
  composing,
  onToggleIndex,
}: {
  onOpenMargin: (tab?: MarginTab) => void;
  onOpenAppearance: () => void;
  marginOpen: boolean;
  composing: boolean;
  onToggleIndex: () => void;
}) {
  const s = useStore();
  const scroller = useRef<HTMLDivElement>(null);
  const [bottom, setBottom] = useState(true);
  const msgs = s.session?.messages ?? [];

  const stickingBottom = useRef(true);
  const autoScrollAt = useRef(0);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stickingBottom.current) {
      autoScrollAt.current = performance.now();
      el.scrollTop = el.scrollHeight;
    }
  }, [msgs]);

  useLayoutEffect(() => {
    const el = scroller.current;
    stickingBottom.current = true;
    setBottom(true);
    if (el) {
      autoScrollAt.current = performance.now();
      el.scrollTop = el.scrollHeight;
    }
  }, [s.session?.id]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      {/* Minimal header */}
      <header className="relative flex h-13 shrink-0 items-center gap-2 border-b border-linesoft px-3 sm:px-5">
        <button
          type="button"
          onClick={onToggleIndex}
          title="Studies (⌘B)"
          aria-label="Toggle sidebar"
          className="focus-ring shrink-0 rounded-md p-1.5 text-ink3 transition-colors hover:bg-raise hover:text-ink"
        >
          <Menu size={16} />
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-2">
          <img src={`${import.meta.env.BASE_URL}doraemon-icon.svg`} width={26} height={26} className="shrink-0 rounded-md" alt="" />
          <h2 className="display truncate text-[14.5px] text-ink">
            {msgs.length > 0 ? s.session?.title || s.session?.topic || "Study" : APP_NAME}
          </h2>
        </div>

        <Btn size="icon" variant="quiet" title="Themes & appearance (⌘,)" onClick={onOpenAppearance}>
          <Palette size={15} />
        </Btn>

        <button
          type="button"
          onClick={() => onOpenMargin()}
          title="Pocket: Memory, Notes, API, Sign in & About (⌘J)"
          className={cn(
            "focus-ring relative flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12px] transition-colors",
            marginOpen
              ? "border-accent bg-accent/8 text-accent"
              : "border-line text-ink2 hover:border-linehard hover:text-ink",
          )}
        >
          <PanelRight size={13} />
          <span>Pocket</span>
          {s.dueCount > 0 && !marginOpen && (
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
          )}
        </button>

        <AccountChip onOpenAccount={() => onOpenMargin("account")} />

        {s.busy && (
          <span className="pointer-events-none absolute inset-x-0 -bottom-px h-px overflow-hidden">
            <span className="block h-full w-1/4" style={{ background: "var(--accent)", animation: "sweep 1.2s linear infinite" }} />
          </span>
        )}
      </header>

      {msgs.length > 0 && <CompanionDock />}

      {/* Page canvas */}
      <div className="relative min-h-0 flex-1">
        <div
          ref={scroller}
          onScroll={() => {
            if (performance.now() - autoScrollAt.current < 90) return;
            const el = scroller.current;
            if (!el) return;
            const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 110;
            stickingBottom.current = atEnd;
            setBottom(atEnd);
          }}
          className="thin absolute inset-0 overflow-y-auto"
        >
          {msgs.length === 0 ? (
            <FirstPage key={s.session.id} onOpenMargin={onOpenMargin} />
          ) : (
            <div className="study-col px-4 pb-10 pt-8 sm:px-8">
              <div className="space-y-8">
                {msgs.filter((m) => !m.hidden).map((m) => (
                  <ErrorBoundary key={m.id} compact fallbackTitle="Could not display this message">
                    <Turn m={m} />
                  </ErrorBoundary>
                ))}
              </div>
            </div>
          )}
        </div>

        {!bottom && !composing && msgs.length > 0 && (
          <button
            type="button"
            onClick={() => {
              stickingBottom.current = true;
              setBottom(true);
              scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
            }}
            className="latest-jump focus-ring settle absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-linehard bg-paper px-3.5 py-1.5 text-[12px] text-ink shadow-[var(--shadow-2)]"
          >
            <ArrowDown size={12} /> Latest
          </button>
        )}
      </div>
    </div>
  );
}

/* ============================================================
   Clean startup sheet — zero fluff, straight to learning
   ============================================================ */
function FirstPage({ onOpenMargin }: { onOpenMargin: (tab: MarginTab) => void }) {
  const s = useStore();
  const previousStudy = useMemo(
    () =>
      s.sessions
        .filter((study) => study.id !== s.session.id && (study.topic.trim() || study.messages.length > 0))
        .sort((a, b) => b.updatedAt - a.updatedAt)[0],
    [s.sessions, s.session.id],
  );
  const [topic, setTopic] = useState("");
  const [greeting, setGreeting] = useState(false);
  useEffect(() => {
    if (!greeting) return;
    const timer = setTimeout(() => setGreeting(false), 2200);
    return () => clearTimeout(timer);
  }, [greeting]);
  const [level, setLevel] = useState("");
  const [goal, setGoal] = useState("");
  const [mode, setMode] = useState<"chat" | "understanding">("chat");
  const [showContext, setShowContext] = useState(false);

  const auth = useAuth();
  const provider = providerById(s.settings.providerId);
  const serverHasKey = Boolean(
    auth.keyStatus[provider.id] || auth.serverInfo?.serverProviders?.includes(provider.id),
  );
  const hasKey = IS_DORAEMON_APP_PREVIEW ||
    (!provider.needsKey || Boolean(s.keys[provider.id]?.trim()) || serverHasKey) &&
    (provider.id !== "custom" || Boolean(s.settings.customBaseUrl.trim()));
  const canStart = Boolean(topic.trim()) && hasKey && !s.busy;

  const go = () => {
    const cleanTopic = topic.trim();
    if (!cleanTopic || s.busy) return;
    s.openSession({
      topic: cleanTopic,
      level: level.trim(),
      goal: goal.trim(),
      mode,
      title: cleanTopic,
    });
  };

  return (
    <div className="story-welcome mx-auto flex min-h-full max-w-[46rem] flex-col justify-center px-5 py-8 sm:px-8">
      <p className="story-chapter-label"><span>01</span> A LITTLE CURIOSITY, A NEW CHAPTER</p>
      {s.settings.appearance?.catEnabled !== false && (
        <button
          type="button"
          className="cat-hero focus-ring mb-2 flex justify-center rounded-full bg-transparent transition-transform active:scale-95"
          onClick={() => { setGreeting(true); s.toast("ok", `${CAT_NAME}: one small step at a time. You’ve got this.`); }}
          aria-label={`Say hello to ${CAT_NAME}`}
          title={`Say hello to ${CAT_NAME}`}
        >
          <StoryRoom greeting={greeting} curious={Boolean(topic.trim())}>
            <CatMascot mood={greeting ? "celebrate" : topic.trim() ? "waiting" : "idle"}
              size={s.settings.appearance?.catSize === "small" ? 186 : s.settings.appearance?.catSize === "large" ? 270 : 230} />
          </StoryRoom>
        </button>
      )}
      <div className="mb-6 text-center">
        <span className="story-intro-overline">DORAEMON’S LITTLE STUDY ROOM</span>
        <h1 className="display mt-1.5 text-[23px] leading-[1.3] text-ink sm:text-[27px]">
          {INTRO_LINE}
        </h1>
        <p className="mx-auto mt-2 max-w-[46ch] text-[14px] leading-relaxed text-ink2">
          {INTRO_SUB}
        </p>
      </div>

      {IS_DORAEMON_APP_PREVIEW && <p className="dora-welcome-sample-note">✦ A safe little test drive. Try the <strong>gravity sample</strong> above.<br /><span>All replies are scripted for this demo—not live AI answers.</span></p>}
      {!hasKey && (
        <button
          type="button"
          onClick={() => onOpenMargin("api")}
          className="focus-ring sheet mb-3 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left"
        >
          <span className="smallcaps text-accent">A little setup first</span>
          <span className="text-[12px] text-ink2">Connect {provider.name} to bring our conversations to life.</span>
          <ArrowRight size={14} className="ml-auto shrink-0 text-ink3" />
        </button>
      )}

      {previousStudy && (
        <button
          type="button"
          onClick={() => s.selectSession(previousStudy.id)}
          className="focus-ring sheet mb-3 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left transition-colors hover:border-linehard"
        >
          <span className="min-w-0 flex-1">
            <span className="smallcaps block text-accent">Pick up where you left off</span>
            <span className="mt-1 block truncate text-[14px] font-medium text-ink">{previousStudy.title || previousStudy.topic}</span>
            <span className="mt-0.5 block text-[11.5px] text-ink3">
              {previousStudy.mode === "understanding" ? DEEP_MODE_LABEL : DIRECT_MODE_LABEL}
            </span>
          </span>
          <ArrowRight size={16} className="shrink-0 text-ink3" />
        </button>
      )}

      {!IS_DORAEMON_APP_PREVIEW && <div className="story-starters" aria-label="Ideas for your next adventure">
        {["Why is the sky blue?", "Help me understand calculus", "A question from my notes"].map((idea, i) =>
          <button key={idea} type="button" onClick={() => setTopic(idea)}><span>{["☁", "✦", "✎"][i]}</span>{idea}</button>)}
      </div>}
      <div className="story-question-card sheet rounded-2xl p-4 sm:p-5">
        <div className="story-card-eyebrow"><span className="story-pocket-icon" /> SOMETHING ON YOUR MIND?</div>
        <div className="flex items-center gap-2">
          <input
            autoFocus
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && go()}
            placeholder={IS_DORAEMON_APP_PREVIEW ? "Try the gravity demo…" : "What’s your next little mystery?"}
            className="min-w-0 flex-1 bg-transparent py-1.5 text-[17px] text-ink placeholder:text-ink3 outline-none"
          />
          <button
            type="button"
            onClick={go}
            disabled={!canStart}
            aria-label="Start session"
            className={cn(
              "story-action story-pocket-action focus-ring inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition-all active:scale-[0.97]",
              canStart
                ? "bg-ink text-paper shadow-[var(--shadow-1)] hover:bg-ink2"
                : "border border-line bg-paper2 text-ink3",
            )}
          >
            <span>Let’s go</span>
            <ArrowRight size={14} strokeWidth={2.2} />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-linesoft pt-3.5 text-[12px]">
          <div className="inline-flex rounded-full border border-line bg-paper2 p-0.5" aria-label="Conversation style">
            {(
              [
                ["chat", DIRECT_MODE_LABEL],
                ["understanding", DEEP_MODE_LABEL],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={cn(
                  "focus-ring rounded-full px-2.5 py-0.5 text-[11.5px] transition-colors",
                  mode === id ? "bg-paper font-medium text-ink shadow-[var(--shadow-1)]" : "text-ink3 hover:text-ink2",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowContext((v) => !v)}
            className="focus-ring rounded-full px-2.5 py-1 text-[11.5px] text-ink3 transition-colors hover:bg-raise hover:text-ink"
          >
            {showContext ? "Hide details" : "+ Background & goal"}
          </button>

          <button
            type="button"
            onClick={() => onOpenMargin("source")}
            className="focus-ring inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] text-ink3 transition-colors hover:bg-raise hover:text-ink"
          >
            <FileText size={12} />
            Notes / PDF
            {s.session.sources.length > 0 && (
              <span className="font-mono text-accent2">({s.session.sources.length})</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenMargin("api")}
            className="focus-ring ml-auto rounded-full px-2 py-1 font-mono text-[11px] text-ink3 transition-colors hover:bg-raise hover:text-ink"
          >
            {IS_DORAEMON_APP_PREVIEW ? "Scripted preview · gravity lesson" : s.model}
          </button>
        </div>

        {showContext && (
          <div className="settle mt-3 grid gap-2.5 border-t border-linesoft pt-3 sm:grid-cols-2">
            <input
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && go()}
              placeholder="What you already know"
              className="w-full rounded-lg border border-line bg-paper2 px-3 py-2 text-[13px] text-ink placeholder:text-ink3 outline-none focus:border-linehard"
            />
            <input
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && go()}
              placeholder="Goal & time (optional)"
              className="w-full rounded-lg border border-line bg-paper2 px-3 py-2 text-[13px] text-ink placeholder:text-ink3 outline-none focus:border-linehard"
            />
          </div>
        )}
      </div>
    </div>
  );
}
