import { useEffect, useRef, useState } from "react";
import { ArrowUp, BookMarked, Image as ImageIcon, Square, X } from "lucide-react";
import { useStore, estTokens } from "../lib/store";
import { providerById } from "../lib/providers";
import type { Attachment } from "../lib/types";
import { uid } from "../lib/types";
import { cn } from "../utils/cn";
import { Btn } from "./ui";

/* What the tutor logs when you tell it how a check landed. */
const LANDED = [
  { id: "clicked", label: "That clicked", kind: "known" as const, msg: "That made sense — carry on with the next idea.", tone: "var(--ok)" },
  { id: "shaky", label: "Partly", kind: "gap" as const, msg: "I think I follow most of it, but something is still fuzzy. Probe that one point before moving on.", tone: "var(--warn)" },
  { id: "lost", label: "I'm lost", kind: "gap" as const, msg: "I'm lost. Explain it again from a completely different angle, starting simpler.", tone: "var(--err)" },
  { id: "misconception", label: "I had it wrong", kind: "misconception" as const, msg: "I was thinking about it the wrong way. Find the flaw in my reasoning.", tone: "var(--accent)" },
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
  { g: "x̂", ins: "$\\hat{x}$", name: "hat" },
];

const PROMPTS = [
  { label: "Where does it come from?", text: "Where does that actually come from? Is it derived, a definition, a postulate, or an empirical law? Show me the reasoning, not just algebra." },
  { label: "What breaks without it?", text: "What problem does this solve? What would we have to do without it, and where does that break?" },
  { label: "Give me a worked example", text: "Let's do a worked example together. You do the first steps, then stop and let me take over." },
  { label: "What's the edge case?", text: "What are the edge cases and the common misconceptions here? Where does this stop being valid?" },
  { label: "Show me a figure", text: "Draw me a figure that makes this obvious. Use a plot block with sliders if a shape matters." },
  { label: "How does it connect?", text: "How does this connect to what we've already covered? Where do similar-looking ideas differ, and why?" },
  { label: "Quiz me", text: "Test me now. Ask me something that checks whether I understand or just memorised a procedure." },
];

export default function Composer() {
  const s = useStore();
  const [text, setText] = useState("");
  const [atts, setAtts] = useState<Attachment[]>([]);
  const [syms, setSyms] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const p = providerById(s.settings.providerId);

  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 320) + "px";
  }, [text]);

  const add = (files: FileList | File[]) => {
    for (const f of Array.from(files).slice(0, 4)) {
      if (!f.type.startsWith("image/")) continue;
      const r = new FileReader();
      r.onload = () => setAtts((prev) => [...prev.slice(0, 3), { id: uid(), name: f.name, mime: f.type, dataUrl: String(r.result), size: f.size }]);
      r.readAsDataURL(f);
    }
  };

  const send = () => {
    if (s.busy) return;
    const t = text;
    if (!t.trim() && !atts.length) return;
    setText("");
    setAtts([]);
    s.send(t, atts, s.awaitingId ?? undefined);
  };

  const quick = (msg: string, kind?: (typeof LANDED)[number]) => {
    if (kind) s.addMemory(kind.kind, `${s.session?.topic ? s.session.topic + ": " : ""}${s.awaiting ?? "current idea"}`, "check");
    s.send(msg, [], s.awaitingId ?? undefined);
  };

  return (
    <div className="shrink-0 border-t border-line bg-paper px-3 pb-3 pt-3 sm:px-8">
      <div className="mx-auto max-w-[46rem]">
        {/* checkpoint bar */}
        {s.awaiting && !s.busy && (
          <div className="settle mb-2.5 rounded-md border border-accent2/40 bg-accent2/5 px-3 py-2.5">
            <div className="mb-2 flex items-baseline gap-2">
              <span className="smallcaps text-accent2">it's waiting on you</span>
              <span className="min-w-0 flex-1 truncate text-[12px] italic text-ink3">{s.awaiting}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {LANDED.map((l) => (
                <button
                  key={l.id}
                  onClick={() => quick(l.msg, l)}
                  className="ring flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] transition-colors"
                  style={{ borderColor: `${l.tone}55`, color: l.tone }}
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: l.tone }} />
                  {l.label}
                </button>
              ))}
              <button onClick={() => quick("Continue with the next idea.")} className="ring rounded-full border border-line px-2.5 py-1 text-[11.5px] text-ink2 hover:border-linehard">
                Just continue
              </button>
            </div>
            <p className="mt-2 text-[11px] leading-snug text-ink3">
              Picking one logs it to memory so the tutor adapts — or just answer in your own words below.
            </p>
          </div>
        )}

        {/* symbol palette */}
        {syms && (
          <div className="settle sheet mb-2 rounded-md p-2.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="smallcaps text-ink3">Symbols</span>
              <button onClick={() => setSyms(false)} className="ring rounded p-0.5 text-ink3 hover:text-ink">
                <X size={12} />
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {SYMBOLS.map((sy) => (
                <button
                  key={sy.ins}
                  title={sy.name}
                  onClick={() => {
                    setText((t) => t + sy.ins);
                    ta.current?.focus();
                  }}
                  className="ring h-7 min-w-7 rounded border border-line bg-paper2 px-1.5 font-mono text-[12px] text-ink hover:border-accent hover:text-accent"
                >
                  {sy.g}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] leading-snug text-ink3">
              Type LaTeX between <code className="font-mono text-accent">$…$</code> for inline maths or <code className="font-mono text-accent">$$…$$</code> for a displayed equation. Both render typeset in the reply.
            </p>
          </div>
        )}

        {/* prompts */}
        <div className="mb-2 flex flex-wrap gap-1">
          {PROMPTS.map((q) => (
            <button
              key={q.label}
              onClick={() => {
                setText(q.text);
                ta.current?.focus();
              }}
              className="ring rounded-full border border-line px-2 py-0.5 text-[11px] text-ink3 transition-colors hover:border-accent hover:text-accent"
            >
              {q.label}
            </button>
          ))}
        </div>

        {/* the box */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files?.length) add(e.dataTransfer.files);
          }}
          className="sheet rounded-lg transition-colors focus-within:border-linehard"
        >
          {!!atts.length && (
            <div className="flex flex-wrap gap-2 border-b border-line px-3 py-2.5">
              {atts.map((a) => (
                <div key={a.id} className="relative">
                  <img src={a.dataUrl} alt={a.name} className="h-14 w-14 rounded border border-line object-cover" />
                  <button onClick={() => setAtts((x) => x.filter((y) => y.id !== a.id))} className="absolute -right-1.5 -top-1.5 rounded-full bg-paper p-0.5 text-ink3 shadow hover:text-err">
                    <X size={10} />
                  </button>
                </div>
              ))}
              <span className="self-center text-[11px] text-ink3">{atts.length} image{atts.length > 1 ? "s" : ""}</span>
            </div>
          )}

          <textarea
            ref={ta}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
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
                ? "Answer the check in your own words…"
                : p.needsKey && !s.keys[p.id]
                  ? "Add a key in the Margin → API, or keep going in rehearsal mode…"
                  : "Ask, answer, or push back…"
            }
            className="thin max-h-[320px] w-full resize-none bg-transparent px-3.5 py-3 text-[15px] leading-[1.7] text-ink placeholder:text-ink3 outline-none"
          />

          <div className="flex items-center gap-1 px-2 pb-2">
            <input ref={file} type="file" accept="image/*" multiple className="hidden" onChange={(e) => e.target.files && add(e.target.files)} />
            <Btn
              size="sm"
              variant="quiet"
              title="Attach an image (for vision models)"
              onClick={() =>
                p.supportsImages
                  ? file.current?.click()
                  : s.toast("err", `${p.name} doesn't take images — switch to OpenAI, Anthropic, Gemini or OpenRouter.`)
              }
            >
              <ImageIcon size={13} />
            </Btn>
            <Btn size="sm" variant="quiet" title="Insert a symbol" onClick={() => setSyms((v) => !v)}>
              <span className="font-mono text-[13px]">∑</span>
            </Btn>
            <Btn
              size="sm"
              variant="quiet"
              title="Re-read your notes — the tutor will re-check your sources"
              onClick={() => s.send("Re-read my attached material and check whether what you just taught matches it. Quote anything that differs.")}
            >
              <BookMarked size={13} />
            </Btn>

            <span className="ml-auto hidden font-mono text-[10.5px] text-ink3 sm:inline">
              {text.length > 0 ? `~${estTokens(text)} tok` : ""}
            </span>

            {s.busy ? (
              <Btn size="sm" onClick={s.stop} className="border border-err/40 text-err">
                <Square size={11} className="fill-current" /> Stop
              </Btn>
            ) : (
              <Btn size="sm" variant="ink" onClick={send} disabled={!text.trim() && !atts.length} className="gap-1.5 px-3">
                Send <ArrowUp size={12} />
              </Btn>
            )}
          </div>
        </div>

        <div className={cn("mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-ink3")}>
          <span>↵ send</span>
          <span>⇧↵ new line</span>
          <span>esc stops</span>
          <span className="ml-auto truncate">
            {s.model} · {s.providerName}
          </span>
        </div>
      </div>
    </div>
  );
}
