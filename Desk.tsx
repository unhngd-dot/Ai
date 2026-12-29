import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardList,
  Copy,
  ListChecks,
  Menu,
  Pencil,
  RefreshCw,
  Trash2,
  Volume2,
} from "lucide-react";
import Lesson from "./Lesson";
import { useStore, sessionToMarkdown } from "../lib/store";
import { checkpointOf, extractProblems } from "../lib/extract";
import { providerById } from "../lib/providers";
import type { ChatMessage } from "../lib/types";
import { cn } from "../utils/cn";
import { Btn, Tag } from "./ui";

/* ============================================================
   One turn on the page
   ============================================================ */
function Turn({ m, index }: { m: ChatMessage; index?: number }) {
  const s = useStore();
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(m.content);
  const [speaking, setSpeaking] = useState(false);
  const isUser = m.role === "user";
  const p = providerById(s.settings.providerId);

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
    const u = new SpeechSynthesisUtterance(m.content.replace(/```[\s\S]*?```/g, " code block ").replace(/[$*#>]/g, ""));
    u.rate = 0.98;
    u.onend = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
    setSpeaking(true);
  };

  if (isUser) {
    return (
      <div className="rise group grid grid-cols-[26px_1fr] gap-3">
        <div className="pt-1 text-right">
          <span className="font-mono text-[10.5px] text-ink3">{index ?? ""}</span>
        </div>
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-1.5">
            <span className="smallcaps text-ink3">you</span>
            {m.replyTo && <Tag tone="viridian">answering the check</Tag>}
          </div>

          {editing ? (
            <div className="sheet rounded-md p-2.5">
              <textarea
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={Math.min(12, draft.split("\n").length + 1)}
                className="thin w-full resize-none bg-transparent text-[14.5px] leading-relaxed text-ink outline-none"
              />
              <div className="mt-1.5 flex justify-end gap-1.5">
                <Btn size="sm" variant="quiet" onClick={() => setEditing(false)}>
                  cancel
                </Btn>
                <Btn
                  size="sm"
                  variant="ink"
                  onClick={() => {
                    setEditing(false);
                    s.editMessage(m.id, draft);
                  }}
                >
                  resend from here
                </Btn>
              </div>
            </div>
          ) : (
            <div className="border-l-2 border-linehard pl-3.5">
              <p className="whitespace-pre-wrap text-[15.5px] leading-[1.75] text-ink">{m.content}</p>
              {!!m.attachments?.length && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {m.attachments.map((a) => (
                    <img key={a.id} src={a.dataUrl} alt={a.name} className="h-24 rounded border border-line object-cover" />
                  ))}
                </div>
              )}
            </div>
          )}

          {!editing && (
            <div className="mt-1.5 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
              <button onClick={copy} title="Copy" className="ring rounded p-1.5 text-ink3 hover:text-ink">
                {copied ? <Check size={12} className="text-ok" /> : <Copy size={12} />}
              </button>
              <button
                title="Edit and resend"
                onClick={() => {
                  setDraft(m.content);
                  setEditing(true);
                }}
                className="ring rounded p-1.5 text-ink3 hover:text-ink"
              >
                <Pencil size={12} />
              </button>
              <button title="Delete" onClick={() => s.deleteMessage(m.id)} className="ring rounded p-1.5 text-ink3 hover:text-err">
                <Trash2 size={12} />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const question = !m.streaming && m.content ? checkpointOf(m.content) : null;
  const problems = !m.streaming && m.content ? extractProblems(m.content) : [];
  const hasBoard = !m.streaming && m.content && /\bpractice problem/i.test(m.content);

  return (
    <div className="rise group grid grid-cols-[26px_1fr] gap-3">
      <div className="pt-1.5">
        <span
          className="flex h-[22px] w-[22px] items-center justify-center rounded-full text-[11px]"
          style={{ background: `${p.hue}1e`, color: p.hue, border: `1px solid ${p.hue}3d` }}
        >
          {p.glyph}
        </span>
      </div>
      <div className="min-w-0">
        <div className="mb-1.5 flex flex-wrap items-center gap-2">
          <span className="smallcaps text-ink3">tutor</span>
          {m.model && <span className="font-mono text-[10.5px] text-ink3">{m.model}</span>}
          {m.streaming && !m.content && (
            <span className="thinking flex items-center gap-1">
              <span className="h-[3px] w-[3px] rounded-full bg-ink3" />
              <span className="h-[3px] w-[3px] rounded-full bg-ink3" />
              <span className="h-[3px] w-[3px] rounded-full bg-ink3" />
              <span className="ml-1 text-[10.5px] italic text-ink3">thinking</span>
            </span>
          )}
          {m.streaming && m.content && <Tag tone="accent">writing</Tag>}
          {m.stopped && <Tag tone="ochre">stopped</Tag>}
        </div>

        {m.error ? (
          <div className="rounded-md border border-err/40 bg-err/5 px-3.5 py-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-err" />
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-err">The request failed</p>
                <p className="mt-1 text-[13px] leading-relaxed text-ink2">{m.error}</p>
                <Btn size="sm" variant="outline" className="mt-2" onClick={s.regenerate}>
                  <RefreshCw size={12} /> Try again
                </Btn>
              </div>
            </div>
          </div>
        ) : m.content ? (
          <div className={cn(m.streaming && "caret")}>
            <Lesson text={m.content} />
          </div>
        ) : (
          !m.streaming && <p className="text-[14px] italic text-ink3">— nothing came back —</p>
        )}

        {question && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-md border border-accent2/40 bg-accent2/5 px-3 py-2">
            <span className="smallcaps text-accent2">check</span>
            <span className="min-w-0 flex-1 truncate text-[12.5px] italic text-ink2">{question}</span>
            <Tag tone="viridian">waiting on you</Tag>
          </div>
        )}

        {(hasBoard || problems.length > 0) && !m.streaming && (
          <div className="mt-3">
            <Btn size="sm" variant="outline" onClick={() => s.addProblems(problems)}>
              <ListChecks size={12} /> Send these to the board
            </Btn>
          </div>
        )}

        {!m.streaming && m.content && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
              <button onClick={copy} title="Copy" className="ring rounded p-1.5 text-ink3 hover:text-ink">
                {copied ? <Check size={12} className="text-ok" /> : <Copy size={12} />}
              </button>
              <button title="Read aloud" onClick={speak} className="ring rounded p-1.5 text-ink3 hover:text-ink">
                <Volume2 size={12} className={speaking ? "text-accent2" : ""} />
              </button>
              <button title="Regenerate" onClick={s.regenerate} className="ring rounded p-1.5 text-ink3 hover:text-ink">
                <RefreshCw size={12} />
              </button>
              <button title="Delete" onClick={() => s.deleteMessage(m.id)} className="ring rounded p-1.5 text-ink3 hover:text-err">
                <Trash2 size={12} />
              </button>
            </div>
            {m.stats && (
              <span className="font-mono text-[10px] text-ink3">
                {m.stats.ttft ? `${m.stats.ttft}ms · ` : ""}
                {(m.stats.ms / 1000).toFixed(1)}s · {m.stats.tokens} tok · {m.stats.tps}/s
                {m.stats.costOut != null && m.stats.costOut > 0 ? ` · $${(m.stats.costIn ?? 0) + m.stats.costOut}` : ""}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================
   The desk
   ============================================================ */
export default function Desk({
  onOpenMargin,
  marginOpen,
  onToggleIndex,
}: {
  onOpenMargin: () => void;
  marginOpen: boolean;
  onToggleIndex: () => void;
}) {
  const s = useStore();
  const scroller = useRef<HTMLDivElement>(null);
  const [bottom, setBottom] = useState(true);
  const msgs = s.session?.messages ?? [];

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && bottom) el.scrollTop = el.scrollHeight;
  }, [msgs, bottom]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
    setBottom(true);
  }, [s.session?.id]);

  const wordCount = useMemo(() => msgs.reduce((n, m) => n + m.content.split(/\s+/).length, 0), [msgs]);
  const turnCount = msgs.filter((m) => m.role === "user").length;

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      {/* header */}
      <header className="relative flex h-13 shrink-0 items-center gap-2.5 border-b border-line px-3 py-2.5 sm:px-5">
        <button onClick={onToggleIndex} title="Your studies (⌘B)" className="ring rounded p-1.5 text-ink3 hover:text-ink">
          <Menu size={15} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <h2 className="display truncate text-[14.5px]">{s.session?.topic || s.session?.title || "New study"}</h2>
            {s.session?.mode === "exam" && <Tag tone="accent">exam prep</Tag>}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink3">
            <span className="truncate">{s.session?.level || "level not set"}</span>
            <span className="opacity-40">·</span>
            <span className="truncate">{s.session?.goal || "no goal"}</span>
            <span className="opacity-40">·</span>
            <span>{s.session?.timeBudget || "open-ended"}</span>
          </div>
        </div>

        <div className="hidden items-center gap-3 text-[11px] text-ink3 sm:flex">
          <span className="font-mono">{turnCount} turns</span>
          <span className="font-mono">{wordCount.toLocaleString()} words</span>
          <span className="font-mono">{s.session?.memory.length ?? 0} memories</span>
        </div>

        <Btn size="icon" variant="quiet" title="Board" onClick={() => s.toast("info", "The practice board lives in the Margin, on the right.")}>
          <ClipboardList size={15} />
        </Btn>
        <Btn
          size="icon"
          variant="quiet"
          title="Export this session"
          onClick={() => {
            const md = sessionToMarkdown(s.session);
            const url = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
            const a = document.createElement("a");
            a.href = url;
            a.download = `${(s.session.topic || s.session.title).replace(/[^\w\s-]/g, "").replace(/\s+/g, "-").toLowerCase()}.md`;
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          <ArrowDown size={15} />
        </Btn>
        <button
          onClick={onOpenMargin}
          className={cn(
            "ring flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[12px] transition-colors",
            marginOpen ? "border-accent bg-accent/5 text-accent" : "border-line text-ink2 hover:border-linehard hover:bg-raise",
          )}
        >
          Margin
          <ChevronDown size={12} className={cn("transition-transform", marginOpen && "rotate-180")} />
        </button>
        {s.busy && (
          <span className="pointer-events-none absolute inset-x-0 -bottom-px h-px overflow-hidden">
            <span className="block h-full w-1/4" style={{ background: "var(--accent)", animation: "sweep 1.2s linear infinite" }} />
          </span>
        )}
      </header>

      {/* page */}
      <div className="relative min-h-0 flex-1">
        <div ref={scroller} onScroll={() => { const el = scroller.current; if (el) setBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 120); }} className="thin absolute inset-0 overflow-y-auto">
          {msgs.length === 0 ? (
            <FirstPage />
          ) : (
            <div className="mx-auto max-w-[46rem] px-4 pb-16 pt-8 sm:px-8">
              {/* the ruled margin, like a real notebook */}
              <div className="relative">
                <span className="pointer-events-none absolute -left-4 top-0 hidden h-full w-px sm:block" style={{ background: "var(--line)" }} />
                <div className="space-y-9">
                  {msgs.map((m, i) => {
                    // number the student's turns, like exercise numbers in a book
                    const n = msgs.slice(0, i).filter((x) => x.role === "user").length + (m.role === "user" ? 1 : 0);
                    return <Turn key={m.id} m={m} index={n || undefined} />;
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {!bottom && (
          <button onClick={() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })} className="settle absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-linehard bg-paper px-3.5 py-1.5 text-[12px] text-ink shadow-[var(--shadow-2)]">
            <ArrowDown size={12} /> Latest
          </button>
        )}
      </div>
    </div>
  );
}

/* ============================================================
   The blank page before anything starts
   ============================================================ */
function FirstPage() {
  const s = useStore();
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("");
  const [goal, setGoal] = useState("");
  const [time, setTime] = useState("");
  const [mode, setMode] = useState<"exam" | "understanding">("understanding");

  const go = () => {
    s.patch({
      topic: topic.trim(),
      level: level.trim(),
      goal: goal.trim(),
      timeBudget: time.trim(),
      mode,
      title: topic.trim() || "Untitled study",
    });
    setTimeout(() => s.openSession(), 60);
  };

  return (
    <div className="mx-auto max-w-[42rem] px-5 py-14 sm:px-8">
      <div className="mb-8">
        <span className="smallcaps text-ink3">first principles</span>
        <h1 className="display mt-2.5 text-[26px] leading-[1.25] sm:text-[31px]">
          Learn it so you could explain it
          <br />
          <span className="underline-hand">to someone else.</span>
        </h1>
        <p className="mt-4 max-w-[52ch] text-[15.5px] leading-[1.75] text-ink2">
          This isn't a chatbot with a nice coat. It's a tutor that works the way understanding actually forms: why the
          thing exists first, intuition before formalism, one idea at a time, and it stops after each one to check that
          you followed.
        </p>
      </div>

      <div className="sheet rounded-lg p-5">
        <div className="space-y-3.5">
          <div>
            <span className="smallcaps mb-1.5 block text-ink3">What are we studying?</span>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && go()}
              placeholder="e.g. Fourier transforms, confidence intervals, the second law"
              className="w-full border-b border-linehard bg-transparent pb-1.5 font-mono text-[15px] text-ink placeholder:text-ink3 outline-none"
            />
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <span className="smallcaps mb-1.5 block text-ink3">What you already know</span>
              <input value={level} onChange={(e) => setLevel(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} placeholder="2nd-year physics, comfortable with calculus" className="w-full rounded-md border border-line bg-paper2 px-2.5 py-2 text-[13.5px] text-ink placeholder:text-ink3 outline-none" />
            </div>
            <div>
              <span className="smallcaps mb-1.5 block text-ink3">Goal and time</span>
              <input value={goal} onChange={(e) => setGoal(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} placeholder="midterm Friday, 3 hours" className="w-full rounded-md border border-line bg-paper2 px-2.5 py-2 text-[13.5px] text-ink placeholder:text-ink3 outline-none" />
            </div>
          </div>
          <div>
            <span className="smallcaps mb-2 block text-ink3">How should it pitch this?</span>
            <div className="flex gap-1.5">
              {([
                ["understanding", "Deep concepts", "Fewer formulas, more why. Best when you want it to stick."],
                ["exam", "Exam prep", "Exact definitions, notation and standard methods, still explained."],
              ] as const).map(([id, label, blurb]) => (
                <button
                  key={id}
                  onClick={() => setMode(id)}
                  className={cn(
                    "ring flex-1 rounded-md border px-3 py-2.5 text-left transition-colors",
                    mode === id ? "border-accent bg-accent/5" : "border-line hover:border-linehard hover:bg-raise",
                  )}
                >
                  <span className={cn("block text-[13px]", mode === id ? "text-accent" : "text-ink")}>{label}</span>
                  <span className="mt-0.5 block text-[11.5px] leading-snug text-ink3">{blurb}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input value={time} onChange={(e) => setTime(e.target.value)} placeholder="How long have you got?" className="w-full rounded-md border border-line bg-paper2 px-2.5 py-2 text-[13.5px] text-ink placeholder:text-ink3 outline-none" />
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3 border-t border-line pt-4">
          <Btn variant="ink" size="lg" onClick={go} disabled={!topic.trim()}>
            <BookOpen size={14} /> Start the session
          </Btn>
          <p className="text-[12px] leading-snug text-ink3">
            It will check your prerequisites before teaching anything — and it won't re-explain what you already know.
          </p>
        </div>
      </div>

      <div className="mt-7 grid gap-3 sm:grid-cols-3">
        {[
          ["It remembers", "Solid, gaps, misconceptions and your course's notation — logged and carried into every reply."],
          ["It draws", "Live plots you can slide, diagrams, tables and proper typeset maths."],
          ["It uses your notes", "Attach the lecture PDF text and it teaches in your course's language, flagging disagreements."],
        ].map(([h, b]) => (
          <div key={h} className="border-t border-line pt-3">
            <p className="display text-[13px] text-ink">{h}</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink3">{b}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
