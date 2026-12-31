"use client";

import React, { memo, useEffect, useId, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import {
  BookOpen,
  Check,
  Compass,
  Copy,
  HelpCircle,
  Info,
  Lightbulb,
  Loader2,
  RotateCcw,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { parsePlotSpec, tryCompileMath } from "@/lib/math";
import {
  classifyFigureFence,
  normalizeLessonMarkdown,
  sanitizeModelSvg,
} from "@/lib/lessonFormat";

const CURVE_COLORS = ["#009fe8", "#f59e0b", "#ec4899", "#10b981"];

/* ============================================================================
   1. INTERACTIVE ALGEBRAIC PLOT WITH LIVE PARAMETER SLIDERS
   ============================================================================ */
function InteractiveSliderPlot({ raw }: { raw: string }) {
  const parsed = useMemo(() => parsePlotSpec(raw), [raw]);

  const initialParamMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of parsed.params) {
      map[p.name] = p.value;
    }
    return map;
  }, [parsed.params]);

  const [paramVals, setParamVals] = useState<Record<string, number>>(initialParamMap);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    setParamVals(initialParamMap);
  }, [initialParamMap]);

  const compiledCurves = useMemo(
    () =>
      parsed.curves
        .map((c, idx) => ({
          name: c.name,
          expr: c.expr,
          color: CURVE_COLORS[idx % CURVE_COLORS.length],
          fn: tryCompileMath(c.expr),
        }))
        .filter((c) => c.fn !== null),
    [parsed.curves]
  );

  const sampled = useMemo(() => {
    if (!compiledCurves.length) return null;
    const [xMin, xMax] = parsed.domain;
    const steps = 140;
    const xValues: number[] = [];
    for (let i = 0; i <= steps; i++) {
      xValues.push(xMin + ((xMax - xMin) * i) / steps);
    }

    const series = compiledCurves.map((c) => {
      const pts: ({ x: number; y: number } | null)[] = xValues.map((x) => {
        const y = c.fn!({ ...paramVals, x });
        if (!Number.isFinite(y) || Math.abs(y) > 1e5) return null;
        return { x, y };
      });
      return { ...c, pts };
    });

    const finiteYs: number[] = [0];
    for (const s of series) {
      for (const pt of s.pts) {
        if (pt) finiteYs.push(pt.y);
      }
    }

    let yMin = Math.min(...finiteYs);
    let yMax = Math.max(...finiteYs);
    if (!Number.isFinite(yMin) || !Number.isFinite(yMax) || Math.abs(yMax - yMin) < 1e-4) {
      yMin = -5;
      yMax = 5;
    } else {
      const span = Math.min(80, yMax - yMin);
      const mid = (yMax + yMin) / 2;
      yMin = mid - span * 0.56;
      yMax = mid + span * 0.56;
    }

    return { xMin, xMax, yMin, yMax, xValues, series };
  }, [compiledCurves, paramVals, parsed.domain]);

  if (!sampled) {
    return <CopyableCodeBlock lang="plot" code={raw} />;
  }

  const { xMin, xMax, yMin, yMax, xValues, series } = sampled;
  const W = 560;
  const H = 240;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const sx = (x: number) => padL + ((x - xMin) / (xMax - xMin)) * plotW;
  const sy = (y: number) => padT + (1 - (y - yMin) / (yMax - yMin)) * plotH;

  const buildPath = (pts: ({ x: number; y: number } | null)[]) => {
    const cmds: string[] = [];
    let penDown = false;
    for (const pt of pts) {
      if (!pt || pt.y < yMin - (yMax - yMin) || pt.y > yMax + (yMax - yMin)) {
        penDown = false;
        continue;
      }
      const px = sx(pt.x).toFixed(1);
      const py = sy(Math.max(yMin, Math.min(yMax, pt.y))).toFixed(1);
      cmds.push(`${penDown ? "L" : "M"} ${px} ${py}`);
      penDown = true;
    }
    return cmds.join(" ");
  };

  const zeroY = yMin <= 0 && yMax >= 0 ? sy(0) : null;
  const zeroX = xMin <= 0 && xMax >= 0 ? sx(0) : null;
  const sliders = parsed.params.filter((p) => !p.fixed);
  const hoverX = hoverIdx !== null ? xValues[hoverIdx] : null;

  return (
    <figure
      className="my-5 overflow-hidden rounded-2xl border p-4"
      style={{
        background: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12.5px] font-semibold" style={{ color: "var(--text-primary)" }}>
          {parsed.label || series.map((s) => `${s.name} = ${s.expr}`).join("  ·  ")}
        </span>
        <div className="flex flex-wrap items-center gap-3 text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
          {series.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1.5 font-mono">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
              <span>{s.name}</span>
            </span>
          ))}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none overflow-hidden rounded-xl"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * W;
          const frac = Math.max(0, Math.min(1, (relX - padL) / plotW));
          setHoverIdx(Math.round(frac * (xValues.length - 1)));
        }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <rect x={padL} y={padT} width={plotW} height={plotH} rx="6" fill="var(--bg-subtle)" opacity="0.7" />

        {zeroY !== null && (
          <line x1={padL} y1={zeroY} x2={W - padR} y2={zeroY} stroke="var(--border-strong)" strokeDasharray="4 4" />
        )}
        {zeroX !== null && (
          <line x1={zeroX} y1={padT} x2={zeroX} y2={H - padB} stroke="var(--border-strong)" strokeDasharray="4 4" />
        )}

        {series.map((s, idx) => (
          <path
            key={s.name}
            d={buildPath(s.pts)}
            fill="none"
            stroke={s.color}
            strokeWidth={idx === 0 ? "2.7" : "2.2"}
            strokeDasharray={idx === 0 ? undefined : "6 4"}
            strokeLinecap="round"
          />
        ))}

        {hoverIdx !== null && hoverX !== null && (
          <g>
            <line
              x1={sx(hoverX)}
              y1={padT}
              x2={sx(hoverX)}
              y2={H - padB}
              stroke="var(--text-muted)"
              strokeWidth="1"
              opacity="0.4"
            />
            {series.map((s) => {
              const pt = s.pts[hoverIdx];
              if (!pt || pt.y < yMin || pt.y > yMax) return null;
              return (
                <circle
                  key={s.name}
                  cx={sx(pt.x)}
                  cy={sy(pt.y)}
                  r="4.5"
                  fill={s.color}
                  stroke="#ffffff"
                  strokeWidth="1.8"
                />
              );
            })}
          </g>
        )}

        <text x={padL} y={H - 8} fontSize="10.5" fill="var(--text-muted)">
          {xMin}
        </text>
        <text x={W - padR} y={H - 8} textAnchor="end" fontSize="10.5" fill="var(--text-muted)">
          {xMax}
        </text>
        <text x={padL - 6} y={padT + 9} textAnchor="end" fontSize="10" fill="var(--text-muted)">
          {yMax.toFixed(1)}
        </text>
        <text x={padL - 6} y={H - padB} textAnchor="end" fontSize="10" fill="var(--text-muted)">
          {yMin.toFixed(1)}
        </text>
      </svg>

      {hoverIdx !== null && hoverX !== null && (
        <div className="mt-1.5 flex flex-wrap gap-3 font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
          <span>x = {hoverX.toFixed(2)}</span>
          {series.map((s) => {
            const pt = s.pts[hoverIdx];
            return pt ? (
              <span key={s.name} style={{ color: s.color }}>
                {s.name} = {pt.y.toFixed(3)}
              </span>
            ) : null;
          })}
        </div>
      )}

      {/* Interactive Parameter Sliders */}
      {sliders.length > 0 && (
        <div
          className="mt-3 space-y-2 border-t pt-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
              Parameters
            </span>
            <button
              type="button"
              onClick={() => setParamVals(initialParamMap)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: "var(--text-secondary)" }}
            >
              <RotateCcw size={11} /> Reset
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {sliders.map((p) => {
              const val = paramVals[p.name] ?? p.value;
              return (
                <label
                  key={p.name}
                  className="flex items-center gap-2.5 rounded-xl border px-3 py-1.5 text-[12px]"
                  style={{
                    background: "var(--bg-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span className="min-w-[54px] font-mono font-semibold" style={{ color: "var(--text-primary)" }}>
                    {p.name} = {Number(val.toFixed(2))}
                  </span>
                  <input
                    type="range"
                    min={p.min}
                    max={p.max}
                    step={p.step}
                    value={val}
                    onChange={(e) =>
                      setParamVals((prev) => ({
                        ...prev,
                        [p.name]: parseFloat(e.target.value),
                      }))
                    }
                    className="min-w-0 flex-1 accent-[#009fe8]"
                  />
                </label>
              );
            })}
          </div>
        </div>
      )}
    </figure>
  );
}

/* ============================================================================
   2. SIMPLE FLOW / DEPENDENCY DIAGRAM BLOCK (```diagram)
   ============================================================================ */
function FlowDiagramBlock({ raw }: { raw: string }) {
  const parsed = useMemo(() => {
    const lines = raw
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    let title = "";
    const nodes = new Map<string, { id: string; round: boolean; note?: string }>();
    const edges: { from: string; to: string; label?: string }[] = [];

    const regNode = (token: string) => {
      const clean = token.trim();
      const round = clean.startsWith("(") && clean.endsWith(")");
      const id = clean.replace(/^[\[(]\s*|\s*[\])]$/g, "");
      if (!nodes.has(id)) {
        nodes.set(id, { id, round });
      }
      return id;
    };

    for (const line of lines) {
      if (/^(label|title|caption)\s*:/i.test(line)) {
        title = line.replace(/^(label|title|caption)\s*:/i, "").trim();
        continue;
      }
      const noteMatch = /^[\[(]([^\])]+)[\])]\s*note\s*:\s*(.+)$/i.exec(line);
      if (noteMatch) {
        const id = regNode(`[${noteMatch[1]}]`);
        const existing = nodes.get(id)!;
        existing.note = noteMatch[2].trim();
        continue;
      }
      if (line.includes("->")) {
        const parts = line.split("->").map((p) => p.trim()).filter(Boolean);
        for (let i = 0; i < parts.length - 1; i++) {
          const fromId = regNode(parts[i]);
          const toId = regNode(parts[i + 1]);
          edges.push({ from: fromId, to: toId });
        }
      }
    }

    return { title, nodes: Array.from(nodes.values()), edges };
  }, [raw]);

  if (parsed.nodes.length === 0) {
    return <CopyableCodeBlock lang="diagram" code={raw} />;
  }

  return (
    <figure
      className="my-5 overflow-x-auto rounded-2xl border p-4"
      style={{
        background: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      {parsed.title && (
        <figcaption className="mb-3 text-[12px] font-semibold" style={{ color: "var(--text-secondary)" }}>
          {parsed.title}
        </figcaption>
      )}
      <div className="flex flex-wrap items-center gap-2 py-1">
        {parsed.nodes.map((node, idx) => (
          <React.Fragment key={node.id}>
            <div className="flex flex-col items-center">
              <div
                className={
                  node.round
                    ? "rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium"
                    : "rounded-xl border px-3.5 py-2 text-[12.5px] font-semibold"
                }
                style={{
                  background: "var(--bg-subtle)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-primary)",
                }}
              >
                {node.id}
              </div>
              {node.note && (
                <span className="mt-1 max-w-[180px] text-center text-[11px] italic" style={{ color: "var(--dora-blue)" }}>
                  ↑ {node.note}
                </span>
              )}
            </div>
            {idx < parsed.nodes.length - 1 && (
              <span className="font-mono text-[14px]" style={{ color: "var(--text-muted)" }}>
                →
              </span>
            )}
          </React.Fragment>
        ))}
      </div>
    </figure>
  );
}

/* ============================================================================
   3. MERMAID DIAGRAM BLOCK (```mermaid)
   ============================================================================ */
function MermaidFigureBlock({ code }: { code: string }) {
  const reactId = useId().replace(/:/g, "");
  const [svg, setSvg] = useState<string>("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const mermaidMod = await import("mermaid");
        const mermaid = mermaidMod.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "neutral",
          flowchart: { curve: "linear" },
        });
        const repaired = code
          .trim()
          .replace(/\[([^\]"]*[()][^\]"]*)\]/g, (_m, inner: string) => `["${inner.replace(/"/g, "'")}"]`);
        const rendered = await mermaid.render(`mmd_${reactId}_${Date.now()}`, repaired);
        if (!cancelled) {
          setSvg(rendered.svg);
          setErr(null);
        }
      } catch (e) {
        if (!cancelled) {
          setErr(e instanceof Error ? e.message : "Could not render diagram");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, reactId]);

  if (err) {
    return <CopyableCodeBlock lang="mermaid" code={code} />;
  }

  if (!svg) {
    return <FigureStreamingCard label="Drawing diagram…" />;
  }

  return (
    <figure
      className="my-5 overflow-x-auto rounded-2xl border p-4"
      style={{
        background: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div
        className="flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </figure>
  );
}

/* ============================================================================
   4. DRAFTING-BOARD SVG FIGURE BLOCK (```svg) WITH .hl ACCENT HIGHLIGHT
   ============================================================================ */
function DraftingSvgBlock({ code }: { code: string }) {
  const cleanSvg = useMemo(() => sanitizeModelSvg(code), [code]);

  if (!cleanSvg) {
    return <CopyableCodeBlock lang="svg" code={code} />;
  }

  return (
    <figure
      className="dora-svg-figure my-5 overflow-x-auto rounded-2xl border p-4"
      style={{
        background: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-primary)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div
        className="flex justify-center [&_svg]:max-h-[380px] [&_svg]:w-full"
        dangerouslySetInnerHTML={{ __html: cleanSvg }}
      />
    </figure>
  );
}

function FigureStreamingCard({ label }: { label: string }) {
  return (
    <div
      className="my-4 flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-[12.5px]"
      style={{
        background: "var(--bg-subtle)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-secondary)",
      }}
    >
      <Loader2 size={14} className="animate-spin" style={{ color: "var(--dora-blue)" }} />
      <span>{label}</span>
    </div>
  );
}

function CopyableCodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      className="my-4 overflow-hidden rounded-2xl border"
      style={{
        background: "var(--bg-subtle)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div
        className="flex items-center justify-between border-b px-4 py-2 text-[11.5px]"
        style={{
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <span className="font-mono lowercase">{lang || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] transition-colors hover:opacity-85"
          style={{ color: "var(--text-secondary)" }}
        >
          {copied ? <Check size={12.5} className="text-emerald-500" /> : <Copy size={12.5} />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed" style={{ color: "var(--text-primary)" }}>
        <code>{code}</code>
      </pre>
    </div>
  );
}

function extractText(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode };
    return extractText(props.children);
  }
  return "";
}

const CALLOUT_STYLES: Record<
  string,
  { label: string; accent: string; bg: string; icon: React.ReactNode }
> = {
  why: {
    label: "Why this exists",
    accent: "#009fe8",
    bg: "rgba(0, 159, 232, 0.06)",
    icon: <Compass size={14} />,
  },
  note: {
    label: "Note",
    accent: "#0284c7",
    bg: "rgba(2, 132, 199, 0.06)",
    icon: <Info size={14} />,
  },
  definition: {
    label: "Definition",
    accent: "#0284c7",
    bg: "rgba(2, 132, 199, 0.06)",
    icon: <BookOpen size={14} />,
  },
  example: {
    label: "Worked example",
    accent: "#d97706",
    bg: "rgba(245, 184, 0, 0.08)",
    icon: <Lightbulb size={14} />,
  },
  check: {
    label: "Your turn",
    accent: "#009fe8",
    bg: "rgba(0, 159, 232, 0.09)",
    icon: <HelpCircle size={14} />,
  },
  misconception: {
    label: "Common misconception",
    accent: "#e60012",
    bg: "rgba(230, 0, 18, 0.06)",
    icon: <TriangleAlert size={14} />,
  },
  warn: {
    label: "Careful",
    accent: "#e60012",
    bg: "rgba(230, 0, 18, 0.06)",
    icon: <TriangleAlert size={14} />,
  },
  source: {
    label: "From your material",
    accent: "#ec4899",
    bg: "rgba(236, 72, 153, 0.07)",
    icon: <BookOpen size={14} />,
  },
  summary: {
    label: "Summary",
    accent: "#10b981",
    bg: "rgba(16, 185, 129, 0.07)",
    icon: <Sparkles size={14} />,
  },
  aside: {
    label: "Aside",
    accent: "#6366f1",
    bg: "rgba(99, 102, 241, 0.06)",
    icon: <Info size={14} />,
  },
  evidence: {
    label: "Evidence",
    accent: "#059669",
    bg: "rgba(16, 185, 129, 0.06)",
    icon: <Check size={14} />,
  },
};

export const MarkdownLesson = memo(function MarkdownLesson({
  content,
  streaming = false,
  hasSources = false,
}: {
  content: string;
  streaming?: boolean;
  hasSources?: boolean;
}) {
  const normalized = useMemo(
    () => normalizeLessonMarkdown(content, streaming),
    [content, streaming]
  );

  return (
    <div className={streaming ? "dora-markdown dora-streaming" : "dora-markdown"}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
        components={{
          pre({ children }) {
            const child = React.Children.toArray(children)[0];
            if (React.isValidElement(child)) {
              const childProps = child.props as { className?: string; children?: React.ReactNode };
              const cls = childProps.className || "";
              const lang = /language-(\w+)/.exec(cls)?.[1]?.toLowerCase() || "";
              const raw = extractText(childProps.children).replace(/\n$/, "");

              if (lang === "figureloading") {
                return <FigureStreamingCard label={`Drawing ${raw.trim() || "figure"}…`} />;
              }

              const kind = classifyFigureFence(lang, raw);
              if (kind === "plot") return <InteractiveSliderPlot raw={raw} />;
              if (kind === "diagram") return <FlowDiagramBlock raw={raw} />;
              if (kind === "mermaid") return <MermaidFigureBlock code={raw} />;
              if (kind === "svg") return <DraftingSvgBlock code={raw} />;
              if (kind === "image") {
                return (
                  <div
                    className="my-4 rounded-2xl border px-4 py-3 text-[13.5px] italic"
                    style={{
                      background: "var(--bg-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    🎨 {raw}
                  </div>
                );
              }
              return <CopyableCodeBlock lang={lang} code={raw} />;
            }
            return <pre>{children}</pre>;
          },
          blockquote({ children }) {
            const rawText = extractText(children).trim();
            const match = /^\[!(\w+)\][ \t]*([^\n]*)\n?([\s\S]*)$/.exec(rawText);
            if (!match) {
              return (
                <blockquote
                  className="my-4 border-l-3 pl-4 italic"
                  style={{ borderColor: "var(--dora-blue)", color: "var(--text-secondary)" }}
                >
                  {children}
                </blockquote>
              );
            }
            const rawKind = match[1].toLowerCase();
            // Source honesty defense in depth: downgrade [!source] if no notes are attached
            const kind = rawKind === "source" && !hasSources ? "note" : rawKind;
            const firstLine = match[2]?.trim();
            const bodyText = match[3]?.trim();
            const meta = CALLOUT_STYLES[kind] ?? CALLOUT_STYLES.note;

            // For [!check] <ONE question> on a single line, show "Your turn" as title and the question as body!
            const showSingleLineAsBody = kind === "check" && firstLine && !bodyText;
            const titleText = showSingleLineAsBody ? meta.label : firstLine || meta.label;
            const contentBody = showSingleLineAsBody ? firstLine : bodyText;

            return (
              <div
                className="my-4 rounded-2xl border px-4 py-3.5"
                style={{
                  background: meta.bg,
                  borderColor: "var(--border-subtle)",
                  borderLeftWidth: "3.5px",
                  borderLeftColor: meta.accent,
                }}
              >
                <div
                  className="mb-1 flex items-center gap-1.5 text-[11.5px] font-bold tracking-wide uppercase"
                  style={{ color: meta.accent }}
                >
                  {meta.icon}
                  <span>{titleText}</span>
                </div>
                {contentBody && (
                  <div className="text-[14.5px] leading-relaxed" style={{ color: "var(--text-primary)" }}>
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm, remarkMath]}
                      rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
                    >
                      {contentBody}
                    </ReactMarkdown>
                  </div>
                )}
              </div>
            );
          },
          table({ children }) {
            return (
              <div
                className="my-4 overflow-x-auto rounded-xl border"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <table className="w-full border-collapse text-left text-[13.5px]">{children}</table>
              </div>
            );
          },
          th({ children }) {
            return (
              <th
                className="border-b px-3.5 py-2.5 font-semibold"
                style={{
                  background: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {children}
              </th>
            );
          },
          td({ children }) {
            return (
              <td
                className="border-b px-3.5 py-2.5"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {children}
              </td>
            );
          },
          a({ href, children }) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noreferrer noopener"
                className="underline decoration-1 underline-offset-3"
                style={{ color: "var(--dora-blue)" }}
              >
                {children}
              </a>
            );
          },
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
});
