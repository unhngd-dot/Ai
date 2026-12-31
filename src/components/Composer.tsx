import { IS_DORAEMON_APP_PREVIEW } from "../lib/previewMode";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, BookMarked, HelpCircle, Image as ImageIcon, Loader2, Sparkles, Square, X } from "lucide-react";
import { useAuth } from "../lib/auth";
import { useStore } from "../lib/store";
import { providerById } from "../lib/providers";
import type { Attachment } from "../lib/types";
import { uid } from "../lib/types";
import { cn } from "../utils/cn";
import { CatMascot } from "./CatMascot";

const LANDED = [
  { id: "clicked", label: "Understood", kind: "known" as const, msg: "That made sense — carry on with the next idea." },
  { id: "lost", label: "I'm lost", kind: "gap" as const, msg: "I'm lost. Re-explain that using a different analogy, starting simpler." },
  { id: "continue", label: "Continue", kind: null, msg: "Continue with the next idea." },
];

const SYMBOLS: { g: string; ins: string; name: string }[] = [
  { g: "x²", ins: "^2", name: "squared" },
  { g: "xⁿ", ins: "^n", name: "power" },
  { g: "√", ins: "sqrt()", name: "root" },
  { g: "∫", ins: "$\\int_{}^{}$", name: "integral" },
  { g: "∑", ins: "$\\sum_{i=1}^{n}$", name: "sum" },
  { g: "∂", ins: "$\\partial$", name: "partial" },
  { g: "≈", ins: "≈", name: "approx" },
  { g: "≠", ins: "≠", name: "not equal" },
  { g: "≤", ins: "≤", name: "at most" },
  { g: "≥", ins: "≥", name: "at least" },
  { g: "→", ins: "→", name: "maps to" },
  { g: "∞", ins: "$\\infty$", name: "infinity" },
  { g: "α", ins: "$\\alpha$", name: "alpha" },
  { g: "θ", ins: "$\\theta$", name: "theta" },
  { g: "λ", ins: "$\\lambda$", name: "lambda" },
  { g: "Δ", ins: "$\\Delta$", name: "delta" },
  { g: "ℝ", ins: "$\\mathbb{R}$", name: "reals" },
  { g: "frac", ins: "$\\frac{a}{b}$", name: "fraction" },
  { g: "v̄", ins: "$\\vec{v}$", name: "vector" },
];

const PROMPTS = [
  { label: "Where does it come from?", text: "Where does that actually come from? Is it derived, a definition, a postulate, or an empirical law? Show me the reasoning, not just algebra." },
  { label: "What breaks without it?", text: "What problem does this solve? What would we have to do without it, and where does that break?" },
  { label: "Worked example", text: "Let's do a worked example together. You do the first steps, then stop and let me take over." },
  { label: "Edge cases", text: "What are the edge cases and common misconceptions here? Where does this stop being valid?" },
  { label: "Quiz me", text: "Test me now. Ask me something that checks whether I understand or just memorised a procedure." },
];

const VISUALS = [
  { label: "Interactive plot", text: "Plot this as an interactive curve (using a ```plot block with parameter sliders) so I can see what changes when parameters move." },
  { label: "Flow diagram", text: "Draw a clean flowchart diagram (using a ```mermaid or ```diagram block) showing how each step connects." },
  { label: "SVG sketch", text: "Draw a clean, labelled SVG diagram (using an ```svg block) showing the underlying structure." },
];

type Drawer = null | "symbols" | "prompts" | "visuals";

export default function Composer({ onActivityChange }: { onActivityChange: (active: boolean) => void }) {
  const [focused, setFocused] = useState(false);
  const s = useStore();
  const auth = useAuth();
  const [text, setText] = useState("");
  useEffect(() => onActivityChange(focused || Boolean(text.trim())), [focused, text, onActivityChange]);
  useEffect(() => () => onActivityChange(false), [onActivityChange]);
  const [atts, setAtts] = useState<Attachment[]>([]);
  const [drawer, setDrawer] = useState<Drawer>(null);
  const [imgPrompt, setImgPrompt] = useState("");
  const [generatingImg, setGeneratingImg] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const p = providerById(s.settings.providerId);
  const hasKey = IS_DORAEMON_APP_PREVIEW ||
    !p.needsKey ||
    !!s.keys[p.id] ||
    !!auth.keyStatus[p.id] ||
    Boolean(auth.serverInfo?.serverProviders?.includes(p.id));

  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 240) + "px";
  }, [text]);

  const add = (files: FileList | File[]) => {
    for (const f of Array.from(files).slice(0, 4)) {
      if (!f.type.startsWith("image/")) continue;
      const r = new FileReader();
      r.onload = () => setAtts((prev) => [...prev.slice(0, 3), { id: uid(), name: f.name, mime: f.type, dataUrl: String(r.result), size: f.size }]);
      r.readAsDataURL(f);
    }
  };

  const canSend = Boolean(text.trim() || atts.length);

  const send = () => {
    if (s.busy || !canSend) return;
    const t = text;
    setText("");
    setAtts([]);
    setDrawer(null);
    s.send(t, atts, s.session.mode === "understanding" ? s.awaitingId ?? undefined : undefined);
  };

  const quick = (item: (typeof LANDED)[number]) => {
    if (item.kind) {
      s.addMemory(item.kind, `${s.session?.topic ? s.session.topic + ": " : ""}${s.awaiting ?? "current idea"}`, "check");
    }
    setDrawer(null);
    s.send(item.msg, [], s.awaitingId ?? undefined);
  };

  const runGenerateImage = async () => {
    const q = imgPrompt.trim();
    if (!q || generatingImg) return;
    setGeneratingImg(true);
    try {
      await s.generateImage(q, true);
      setImgPrompt("");
      setDrawer(null);
      s.toast("ok", "Illustration added");
    } catch (e: any) {
      s.toast("err", String(e?.message || e));
    } finally {
      setGeneratingImg(false);
    }
  };

  const toggleDrawer = (d: Exclude<Drawer, null>) => setDrawer((cur) => (cur === d ? null : d));

  const showQuickBar = Boolean(s.session.mode === "understanding" && s.awaiting && !s.busy && text.trim().length === 0 && !drawer);

  return (
    <div className="story-composer shrink-0 bg-transparent px-3 pb-4 pt-2 sm:px-8">
      <div className="study-col">
        {/* Quiet quick-reply chips while waiting on a check */}
        {showQuickBar && (
          <div className="settle mb-2 flex flex-wrap items-center gap-1.5">
            {LANDED.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => quick(item)}
                className="focus-ring rounded-full border border-line bg-paper2 px-3 py-1 text-[11.5px] text-ink2 transition-colors hover:border-linehard hover:text-ink"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={s.dismissCheckpoint}
              title="Hide quick replies"
              className="focus-ring ml-auto rounded p-1 text-ink3 hover:text-ink"
            >
              <X size={12} />
            </button>
          </div>
        )}

        {/* Drawer: Math symbols */}
        {drawer === "symbols" && (
          <div className="settle sheet mb-2 rounded-lg p-2.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="smallcaps text-ink3">Math symbols</span>
              <button type="button" onClick={() => setDrawer(null)} className="focus-ring rounded p-0.5 text-ink3 hover:text-ink">
                <X size={12} />
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {SYMBOLS.map((sy) => (
                <button
                  key={sy.ins}
                  type="button"
                  title={sy.name}
                  onClick={() => {
                    setText((t) => t + sy.ins);
                    ta.current?.focus();
                  }}
                  className="focus-ring h-7 min-w-7 rounded border border-line bg-paper2 px-1.5 font-mono text-[12px] text-ink hover:border-accent hover:text-accent"
                >
                  {sy.g}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Drawer: Conceptual prompts */}
        {drawer === "prompts" && (
          <div className="settle sheet mb-2 rounded-lg p-2.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="smallcaps text-ink3">Follow-up</span>
              <button type="button" onClick={() => setDrawer(null)} className="focus-ring rounded p-0.5 text-ink3 hover:text-ink">
                <X size={12} />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PROMPTS.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => {
                    setText(q.text);
                    setDrawer(null);
                    ta.current?.focus();
                  }}
                  className="focus-ring rounded-full border border-line bg-paper2 px-2.5 py-1 text-[11.5px] text-ink2 transition-colors hover:border-accent hover:text-accent"
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Drawer: Unified Visuals & AI Image Generator */}
        {drawer === "visuals" && (
          <div className="settle sheet mb-2 space-y-2.5 rounded-lg p-3">
            <div className="flex items-center justify-between">
              <span className="smallcaps text-ink3">Visuals &amp; illustrations</span>
              <button type="button" onClick={() => setDrawer(null)} className="focus-ring rounded p-0.5 text-ink3 hover:text-ink">
                <X size={12} />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {VISUALS.map((v) => (
                <button
                  key={v.label}
                  type="button"
                  onClick={() => {
                    setDrawer(null);
                    s.send(v.text, [], s.session.mode === "understanding" ? s.awaitingId ?? undefined : undefined);
                  }}
                  className="focus-ring rounded-full border border-line bg-paper2 px-2.5 py-1 text-[11.5px] text-ink2 hover:border-accent2 hover:text-accent2"
                >
                  {v.label}
                </button>
              ))}
            </div>
            <div className="flex gap-1.5 border-t border-line pt-2.5">
              <input
                value={imgPrompt}
                onChange={(e) => setImgPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void runGenerateImage();
                  if (e.key === "Escape") setDrawer(null);
                }}
                placeholder="Describe an illustration to generate…"
                className="min-w-0 flex-1 rounded-md border border-line bg-paper2 px-2.5 py-1.5 text-[12.5px] text-ink placeholder:text-ink3 outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={() => void runGenerateImage()}
                disabled={!imgPrompt.trim() || generatingImg}
                className={cn(
                  "focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors",
                  imgPrompt.trim() && !generatingImg
                    ? "bg-ink text-paper hover:bg-ink2"
                    : "border border-line bg-paper2 text-ink3",
                )}
              >
                {generatingImg ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                {generatingImg ? "Drawing…" : "Generate"}
              </button>
            </div>
          </div>
        )}

        {/* Composer box */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files?.length) add(e.dataTransfer.files);
          }}
          className="sheet rounded-2xl transition-colors focus-within:border-linehard"
        >
          {!!atts.length && (
            <div className="flex flex-wrap gap-2 border-b border-line px-3.5 py-2.5">
              {atts.map((a) => (
                <div key={a.id} className="relative">
                  <img src={a.dataUrl} alt={a.name} className="h-14 w-14 rounded-md border border-line object-cover" />
                  <button
                    type="button"
                    onClick={() => setAtts((x) => x.filter((y) => y.id !== a.id))}
                    className="absolute -right-1.5 -top-1.5 rounded-full border border-line bg-paper p-0.5 text-ink3 shadow hover:text-err"
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <textarea
            ref={ta}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Enter is for writing freely; use Ctrl/⌘+Enter or the Send
              // button when you're ready to submit.
              if (
                e.key === "Enter" &&
                (e.ctrlKey || e.metaKey) &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                send();
              }
              if (e.key === "Escape" && s.busy) s.stop();
            }}
            onPaste={(e) => {
              const imgs = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
              if (imgs.length) {
                e.preventDefault();
                add(imgs);
              }
            }}
            rows={1}
            placeholder={
              s.awaiting
                ? "Write your answer…"
                : !hasKey
                  ? "Write a message (or add an API key in Margin)…"
                  : "Tell me what’s on your mind…"
            }
            title="Enter adds a new line. Use Ctrl+Enter or the Send button to send."
            className="thin max-h-[240px] w-full resize-none bg-transparent px-4 pb-2 pt-3 text-[15px] leading-[1.6] text-ink placeholder:text-ink3 outline-none"
          />

          <p className="hidden px-4 pb-1 text-[10px] text-ink3 sm:block">
            Enter for a new line · Ctrl/⌘+Enter to send
          </p>
          <div className="flex items-center gap-1 px-2.5 pb-2.5">
            <input ref={file} type="file" accept="image/*" multiple className="hidden" onChange={(e) => e.target.files && add(e.target.files)} />
            <ToolBtn
              title="Attach image"
              onClick={() =>
                p.supportsImages
                  ? file.current?.click()
                  : s.toast("err", `${p.name} doesn't accept images — switch to OpenAI, Anthropic, Gemini, or OpenRouter.`)
              }
            >
              <ImageIcon size={15} />
            </ToolBtn>
            <ToolBtn title="Math symbols" active={drawer === "symbols"} onClick={() => toggleDrawer("symbols")}>
              <span className="font-mono text-[14px] leading-none">∑</span>
            </ToolBtn>
            <ToolBtn title="Plots, diagrams & illustrations" active={drawer === "visuals"} onClick={() => toggleDrawer("visuals")}>
              <Sparkles size={15} />
            </ToolBtn>
            <ToolBtn title="Follow-up prompts" active={drawer === "prompts"} onClick={() => toggleDrawer("prompts")}>
              <HelpCircle size={15} />
            </ToolBtn>
            {s.session?.sources?.length > 0 && (
              <ToolBtn
                title="Check against attached notes"
                onClick={() => s.send("Re-read my attached material and check whether what you just taught matches it. Quote anything that differs.")}
              >
                <BookMarked size={15} />
              </ToolBtn>
            )}

            <div className="ml-auto flex items-center gap-2">
              {s.busy ? (
                <div className="flex items-center gap-2">
                  {s.settings.appearance?.catEnabled !== false && (
                    <CatMascot
                      mood={s.session?.messages[s.session?.messages.length - 1]?.content ? "writing" : "thinking"}
                      size={s.settings.appearance?.catSize === "small" ? 30 : s.settings.appearance?.catSize === "large" ? 46 : 38}
                    />
                  )}
                  <button
                    type="button"
                    onClick={s.stop}
                    aria-label="Stop response"
                    className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-full border border-err/40 bg-err/10 px-3.5 text-[12px] font-medium text-err transition-colors hover:bg-err/15"
                  >
                    <Square size={11} className="fill-current" />
                    Stop
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={send}
                  disabled={!canSend}
                  aria-label="Send message"
                  className={cn(
                    "story-action story-pocket-action focus-ring inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition-all active:scale-[0.97]",
                    canSend
                      ? "bg-ink text-paper shadow-[var(--shadow-1)] hover:bg-ink2"
                      : "border border-line bg-paper2 text-ink3",
                  )}
                >
                  <span>Send</span>
                  <ArrowUp size={14} strokeWidth={2.2} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ToolBtn({
  children,
  title,
  active,
  onClick,
}: {
  children: React.ReactNode;
  title: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={cn(
        "focus-ring flex h-8 w-8 items-center justify-center rounded-full transition-colors",
        active ? "bg-raise text-accent" : "text-ink3 hover:bg-raise hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
