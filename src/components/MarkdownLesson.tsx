import React, { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import {
  Activity,
  BookOpen,
  Check,
  Compass,
  Copy,
  HelpCircle,
  Info,
  Lightbulb,
  Loader2,
  PenTool,
  RotateCcw,
  Sparkles,
  TriangleAlert,
  Workflow,
} from "lucide-react";
import { parsePlotSpec, tryCompileMath } from "@/lib/math";
import {
  classifyFigureFence,
  normalizeLessonMarkdown,
  sanitizeModelSvg,
} from "@/lib/lessonFormat";
import { formatTick, niceTicks, parseChartSpec, parseNetworkSpec, parseSankeySpec, parseScene3dSpec } from "@/lib/diagramSpec";
import { FigureCard, downloadTextFile, serializeSvg, slugifyTitle } from "@/components/diagrams/FigureCard";
import { ChartFigure } from "@/components/diagrams/ChartFigure";
import { NetworkFigure, SankeyFigure } from "@/components/diagrams/NetworkFigure";
import { Scene3DFigure } from "@/components/diagrams/Scene3DFigure";

const CURVE_COLORS = ["#2b7fff", "#e4a11b", "#d9557a", "#12b0a0"];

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
  const xTicks = niceTicks(xMin, xMax, 5).ticks.filter((t) => t >= xMin && t <= xMax);
  const yTicks = niceTicks(yMin, yMax, 5).ticks.filter((t) => t >= yMin && t <= yMax);
  const sliders = parsed.params.filter((p) => !p.fixed);
  const hoverX = hoverIdx !== null ? xValues[hoverIdx] : null;

  return (
    <FigureCard kind="Interactive plot" icon={<Activity size={15} />} copyText={raw} padBody={false}>
      <div className="p-4">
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
            strokeWidth={idx === 0 ? "2.3" : "1.9"}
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
                  r="4"
                  fill={s.color}
                  stroke="var(--bg-elevated)"
                  strokeWidth="1.8"
                />
              );
            })}
          </g>
        )}

        {xTicks.map((t) => (
          <g key={`xt-${t}`}>
            <line
              x1={sx(t)}
              x2={sx(t)}
              y1={padT}
              y2={H - padB}
              stroke="var(--border-subtle)"
              strokeDasharray="3 6"
            />
            <text
              x={sx(t)}
              y={H - padB + 15}
              textAnchor="middle"
              fontSize="10.5"
              fill="var(--text-muted)"
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {formatTick(t)}
            </text>
          </g>
        ))}
        {yTicks.map((t) => (
          <g key={`yt-${t}`}>
            <line
              x1={padL}
              x2={W - padR}
              y1={sy(t)}
              y2={sy(t)}
              stroke="var(--border-subtle)"
              strokeDasharray="3 6"
            />
            <text
              x={padL - 8}
              y={sy(t) + 3.5}
              textAnchor="end"
              fontSize="10.5"
              fill="var(--text-muted)"
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {formatTick(t)}
            </text>
          </g>
        ))}
        <line
          x1={padL}
          x2={W - padR}
          y1={H - padB}
          y2={H - padB}
          stroke="var(--border-strong)"
          strokeWidth="1"
          opacity="0.7"
        />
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
                    className="min-w-0 flex-1" style={{ accentColor: "var(--dora-blue)" }}
                  />
                </label>
              );
            })}
          </div>
        </div>
      )}
      </div>
    </FigureCard>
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

  const arrowId = `dora-flow-${useId().replace(/:/g, "")}`;
  const svgWrapRef = useRef<HTMLDivElement>(null);

  if (parsed.nodes.length === 0) {
    return <CopyableCodeBlock lang="diagram" code={raw} />;
  }

  // Layered layout: each node's layer = longest dependency chain reaching it,
  // so branching/merging flows draw as columns left -> right like Claude.
  const wrapWords = (text: string, maxChars: number): string[] => {
    const words = text.split(/\s+/).filter(Boolean);
    const linesOut: string[] = [];
    let cur = "";
    for (const w of words) {
      if (cur && (cur + " " + w).length > maxChars) {
        linesOut.push(cur);
        cur = w;
      } else {
        cur = cur ? `${cur} ${w}` : w;
      }
      while (cur.length > maxChars + 6) {
        linesOut.push(cur.slice(0, maxChars));
        cur = cur.slice(maxChars);
      }
    }
    if (cur) linesOut.push(cur);
    return linesOut.length ? linesOut : [text];
  };

  const layerOf = new Map<string, number>(parsed.nodes.map((n) => [n.id, 0] as const));
  for (let iter = 0; iter < parsed.nodes.length + 1; iter++) {
    for (const e of parsed.edges) {
      const next = (layerOf.get(e.from) ?? 0) + 1;
      if (next > (layerOf.get(e.to) ?? 0)) layerOf.set(e.to, next);
    }
  }
  const columns = new Map<number, typeof parsed.nodes>();
  for (const node of parsed.nodes) {
    const layer = layerOf.get(node.id) ?? 0;
    if (!columns.has(layer)) columns.set(layer, []);
    columns.get(layer)!.push(node);
  }
  const nodeW = 176;
  const colGap = 58;
  const rowGap = 26;
  const charsPerLine = 19;
  const nodeH = (node: (typeof parsed.nodes)[number]) =>
    30 + wrapWords(node.id, charsPerLine).length * 16 + (node.note ? 16 : 0);
  const colHeights = [...columns.entries()].map(([, ns]) =>
    ns.reduce((acc, n) => acc + nodeH(n), 0) + rowGap * Math.max(0, ns.length - 1),
  );
  const contentH = Math.max(60, ...colHeights);
  const W = 24 + columns.size * nodeW + Math.max(0, columns.size - 1) * colGap + 24;
  const H = contentH + 48;
  const posOf = new Map<string, { x: number; y: number; h: number }>();
  for (const [layer, ns] of [...columns.entries()].sort((a, b) => a[0] - b[0])) {
    const total = ns.reduce((acc, n) => acc + nodeH(n), 0) + rowGap * Math.max(0, ns.length - 1);
    let y = 24 + (contentH - total) / 2;
    const x = 24 + layer * (nodeW + colGap);
    for (const n of ns) {
      const h = nodeH(n);
      posOf.set(n.id, { x, y, h });
      y += h + rowGap;
    }
  }

  return (
    <FigureCard
      kind="Diagram"
      icon={<Workflow size={15} />}
      title={parsed.title}
      copyText={raw}
      onDownload={() => {
        const svgEl = svgWrapRef.current?.querySelector("svg");
        const markup = serializeSvg(svgEl as SVGSVGElement | null);
        if (markup) downloadTextFile(`${slugifyTitle(parsed.title, "diagram")}.svg`, markup);
      }}
    >
      <div ref={svgWrapRef} className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full select-none"
          style={{ minWidth: Math.min(W, 560) }}
          role="img"
          aria-label={parsed.title || "Flow diagram"}
        >
          <defs>
            <marker id={arrowId} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto-start-reverse">
              <path d="M 0 1 L 9 5 L 0 9 z" fill="var(--text-muted)" />
            </marker>
          </defs>
          {parsed.edges.map((e, i) => {
            const a = posOf.get(e.from);
            const b = posOf.get(e.to);
            if (!a || !b) return null;
            const x1 = a.x + nodeW;
            const y1 = a.y + a.h / 2;
            const x2 = b.x - 4;
            const y2 = b.y + b.h / 2;
            const bend = Math.max(18, (x2 - x1) / 2);
            return (
              <path
                key={i}
                d={`M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`}
                fill="none"
                stroke="var(--text-muted)"
                strokeWidth="1.7"
                opacity="0.75"
                markerEnd={`url(#${arrowId})`}
              />
            );
          })}
          {parsed.nodes.map((node) => {
            const p = posOf.get(node.id)!;
            const lines = wrapWords(node.id, charsPerLine);
            const textY = p.y + p.h / 2 - ((lines.length - 1) * 16) / 2 + (node.note ? -8 : 0);
            return (
              <g key={node.id}>
                <rect
                  x={p.x}
                  y={p.y}
                  width={nodeW}
                  height={p.h - (node.note ? 16 : 0)}
                  rx={node.round ? (p.h - (node.note ? 16 : 0)) / 2 : 12}
                  fill="var(--bg-subtle)"
                  stroke="var(--border-strong)"
                  strokeWidth="1.4"
                />
                {lines.map((line, li) => (
                  <text
                    key={li}
                    x={p.x + nodeW / 2}
                    y={textY + li * 16 + 4}
                    textAnchor="middle"
                    fontSize="12.5"
                    fontWeight={node.round ? 500 : 600}
                    fill="var(--text-primary)"
                  >
                    {line}
                  </text>
                ))}
                {node.note && (
                  <text
                    x={p.x + nodeW / 2}
                    y={p.y + p.h - 5}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontStyle="italic"
                    fill="var(--dora-blue)"
                  >
                    ↑ {node.note}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </FigureCard>
  );
}

/* ============================================================================
   3. MERMAID DIAGRAM BLOCK (```mermaid)
   ============================================================================ */
function MermaidFigureBlock({ code }: { code: string }) {
  const reactId = useId().replace(/:/g, "");
  const wrapRef = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<string>("");
  const [err, setErr] = useState<string | null>(null);
  const [themeNonce, setThemeNonce] = useState(0);

  // The app theme lives as inline CSS variables on an ancestor element.
  // Watch that element's style so diagrams re-render in the new theme
  // (Mermaid bakes colours into its SVG, unlike our CSS-var charts).
  useEffect(() => {
    const host = wrapRef.current;
    if (!host) return;
    let el: HTMLElement | null = host;
    while (el && !el.style?.getPropertyValue("--bg-canvas")) el = el.parentElement;
    const target = el ?? document.documentElement;
    let timer = 0;
    const obs = new MutationObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setThemeNonce((n) => n + 1), 120);
    });
    obs.observe(target, { attributes: true, attributeFilter: ["style"] });
    return () => {
      obs.disconnect();
      window.clearTimeout(timer);
    };
    // Re-attached when the SVG mounts (the wrapper ref does not exist yet
    // while the "drawing…" placeholder is shown).
  }, [svg]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const mermaidMod = await import("mermaid");
        const mermaid = mermaidMod.default;
        const hostStyles = getComputedStyle(wrapRef.current ?? document.documentElement);
        const cssVar = (name: string, fallback: string) =>
          hostStyles.getPropertyValue(name).trim() || fallback;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "base",
          fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
          themeVariables: {
            background: "transparent",
            primaryColor: cssVar("--bg-subtle", "#f3f8fc"),
            primaryTextColor: cssVar("--text-primary", "#0f2233"),
            primaryBorderColor: cssVar("--border-strong", "rgba(0,159,232,0.28)"),
            secondaryColor: cssVar("--bg-elevated", "#ffffff"),
            secondaryTextColor: cssVar("--text-primary", "#0f2233"),
            secondaryBorderColor: cssVar("--border-strong", "rgba(0,159,232,0.28)"),
            tertiaryColor: cssVar("--bg-canvas", "#fcfdff"),
            tertiaryTextColor: cssVar("--text-secondary", "#3e566d"),
            lineColor: cssVar("--text-muted", "#72899e"),
            textColor: cssVar("--text-primary", "#0f2233"),
            mainBkg: cssVar("--bg-subtle", "#f3f8fc"),
            nodeBorder: cssVar("--border-strong", "rgba(0,159,232,0.28)"),
            clusterBkg: cssVar("--bg-subtle", "#f3f8fc"),
            edgeLabelBackground: cssVar("--bg-elevated", "#ffffff"),
            actorBkg: cssVar("--bg-subtle", "#f3f8fc"),
            actorBorder: cssVar("--border-strong", "rgba(0,159,232,0.28)"),
            actorTextColor: cssVar("--text-primary", "#0f2233"),
            signalColor: cssVar("--text-secondary", "#3e566d"),
            signalTextColor: cssVar("--text-primary", "#0f2233"),
            labelBoxBkgColor: cssVar("--bg-elevated", "#ffffff"),
            labelTextColor: cssVar("--text-primary", "#0f2233"),
          },
          flowchart: {
            curve: "basis",
            padding: 14,
            nodeSpacing: 46,
            rankSpacing: 58,
            useMaxWidth: true,
          },
          sequence: { actorMargin: 62, messageMargin: 38, useMaxWidth: true },
          er: { useMaxWidth: true },
          class: { useMaxWidth: true },
          state: { useMaxWidth: true },
          gantt: { useMaxWidth: true, barHeight: 22, barGap: 5 },
          pie: { useMaxWidth: true, textPosition: 0.62 },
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
  }, [code, reactId, themeNonce]);

  if (err) {
    return <CopyableCodeBlock lang="mermaid" code={code} />;
  }

  if (!svg) {
    return <FigureStreamingCard label="Drawing diagram…" />;
  }

  const firstLine = code.trim().split("\n")[0]?.replace(/^%%\s*/, "").slice(0, 60) ?? "";

  return (
    <FigureCard
      kind="Diagram"
      icon={<Workflow size={15} />}
      title={/^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram|erDiagram|mindmap|gantt|pie|timeline)/i.test(firstLine) ? undefined : firstLine || undefined}
      copyText={code}
      onDownload={() => {
        const svgEl = wrapRef.current?.querySelector("svg");
        const markup = serializeSvg(svgEl as SVGSVGElement | null);
        if (markup) downloadTextFile("diagram.svg", markup);
      }}
    >
      <div ref={wrapRef} className="dora-mermaid overflow-x-auto">
        <div
          className="flex justify-center [&_svg]:h-auto [&_svg]:max-w-full"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
    </FigureCard>
  );
}

/* ============================================================================
   4. DRAFTING-BOARD SVG FIGURE BLOCK (```svg) WITH .hl ACCENT HIGHLIGHT
   ============================================================================ */
function DraftingSvgBlock({ code }: { code: string }) {
  const cleanSvg = useMemo(() => sanitizeModelSvg(code), [code]);

  // `<desc>` is the drawing's caption — the app lifts it into the plate header
  // instead of leaving every technical figure titled "Figure".
  const caption = useMemo(() => {
    const raw = /<desc[^>]*>([\s\S]*?)<\/desc>/i.exec(cleanSvg)?.[1] ?? "";
    const text = raw
      .replace(/<[^>]*>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/\s+/g, " ")
      .trim();
    return text.length > 88 ? `${text.slice(0, 85).trim()}…` : text;
  }, [cleanSvg]);

  if (!cleanSvg) {
    return <CopyableCodeBlock lang="svg" code={code} />;
  }

  return (
    <FigureCard
      kind="Figure"
      icon={<PenTool size={15} />}
      title={caption || undefined}
      copyText={cleanSvg}
      onDownload={() => downloadTextFile("figure.svg", cleanSvg)}
    >
      <div className="dora-svg-figure overflow-x-auto" style={{ color: "var(--text-primary)" }}>
        <div
          className="flex justify-center [&_svg]:h-auto [&_svg]:w-full"
          dangerouslySetInnerHTML={{ __html: cleanSvg }}
        />
      </div>
    </FigureCard>
  );
}

function FigureStreamingCard({ label }: { label: string }) {
  return (
    <div
      className="my-4 flex items-center gap-3 rounded-2xl border px-4 py-3.5"
      style={{
        background: "var(--bg-subtle)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-secondary)",
      }}
    >
      <span
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
        style={{ background: "var(--dora-blue-soft)" }}
      >
        <Loader2 size={14} className="animate-spin" style={{ color: "var(--dora-blue)" }} />
      </span>
      <span className="text-[12.5px] font-medium">{label}</span>
      <span className="ml-auto flex gap-1" aria-hidden>
        <span className="typing-dot" />
        <span className="typing-dot" />
        <span className="typing-dot" />
      </span>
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
      className="my-4 overflow-hidden rounded-2xl border shadow-[var(--shadow-card)]"
      style={{
        background: "var(--bg-subtle)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div
        className="flex items-center justify-between border-b px-4 py-2"
        style={{
          borderColor: "var(--border-subtle)",
          background: "var(--bg-elevated)",
        }}
      >
        <span className="flex items-center gap-2">
          <span className="flex gap-1.5" aria-hidden>
            <span className="h-2 w-2 rounded-full" style={{ background: "var(--dora-red)", opacity: 0.55 }} />
            <span className="h-2 w-2 rounded-full" style={{ background: "var(--dora-bell)", opacity: 0.65 }} />
            <span className="h-2 w-2 rounded-full" style={{ background: "var(--dora-blue)", opacity: 0.6 }} />
          </span>
          <span className="font-mono text-[11.5px] font-semibold lowercase" style={{ color: "var(--text-muted)" }}>
            {lang || "code"}
          </span>
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11.5px] font-medium transition-all hover:bg-[var(--bg-hover)] active:scale-95"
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
              if (kind === "chart") {
                const spec = parseChartSpec(raw);
                return spec ? <ChartFigure spec={spec} raw={raw} /> : <CopyableCodeBlock lang="chart" code={raw} />;
              }
              if (kind === "network") {
                const spec = parseNetworkSpec(raw);
                return spec ? <NetworkFigure spec={spec} raw={raw} /> : <CopyableCodeBlock lang="network" code={raw} />;
              }
              if (kind === "sankey") {
                const spec = parseSankeySpec(raw);
                return spec ? <SankeyFigure spec={spec} raw={raw} /> : <CopyableCodeBlock lang="sankey" code={raw} />;
              }
              if (kind === "3d") {
                const spec = parseScene3dSpec(raw);
                return spec ? <Scene3DFigure spec={spec} raw={raw} /> : <CopyableCodeBlock lang="3d" code={raw} />;
              }
              if (kind === "plot") return <InteractiveSliderPlot raw={raw} />;
              if (kind === "diagram") return <FlowDiagramBlock raw={raw} />;
              if (kind === "mermaid") return <MermaidFigureBlock code={raw} />;
              if (kind === "svg") return <DraftingSvgBlock code={raw} />;
              if (kind === "image") {
                return (
                  <div
                    className="my-4 flex items-start gap-3 rounded-2xl border px-4 py-3.5"
                    style={{
                      background: "var(--bg-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <span
                      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                      style={{ background: "var(--dora-blue-soft)", color: "var(--dora-blue)" }}
                    >
                      <Sparkles size={14} />
                    </span>
                    <span className="text-[13.5px] leading-relaxed italic">{raw}</span>
                  </div>
                );
              }
              return <CopyableCodeBlock lang={lang} code={raw} />;
            }
            return <pre>{children}</pre>;
          },
          blockquote({ node, children }) {
            // ReactMarkdown has already run rehype-katex on `children`. Extracting
            // text from those nodes would include MathML, the TeX annotation, and
            // the visual HTML at once. Use the original source slice instead so
            // callout bodies are parsed exactly once, including their math delimiters.
            const start = node?.position?.start.offset;
            const end = node?.position?.end.offset;
            const sourceBlock =
              typeof start === "number" && typeof end === "number"
                ? normalized.slice(start, end)
                : "";
            const rawText = (
              sourceBlock
                ? sourceBlock
                    .split("\n")
                    .map((line) => line.replace(/^ {0,3}> ?/, ""))
                    .join("\n")
                : extractText(children)
            ).trim();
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
                className="my-4 overflow-hidden rounded-2xl border shadow-[var(--shadow-card)]"
                style={{
                  background: meta.bg,
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div
                  className="h-1 w-full"
                  style={{ background: `linear-gradient(90deg, ${meta.accent}, transparent 85%)` }}
                />
                <div className="px-4 py-3.5">
                  <div className="mb-1.5 flex items-center gap-2">
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-full"
                      style={{ background: `${meta.accent}1f`, color: meta.accent }}
                    >
                      {meta.icon}
                    </span>
                    <span
                      className="text-[11.5px] font-bold tracking-wider uppercase"
                      style={{ color: meta.accent }}
                    >
                      {titleText}
                    </span>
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
