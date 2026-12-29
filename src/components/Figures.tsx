import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Download, Image as ImageIcon, Loader2, RefreshCw } from "lucide-react";
import { tryCompile, parsePlot, type Fn, type Param } from "../lib/math";
import { useStore } from "../lib/store";

function tickFormat(n: number) {
  if (Math.abs(n) >= 1e5 || (Math.abs(n) < 1e-4 && n !== 0)) return n.toExponential(1);
  if (Number.isInteger(n)) return String(n);
  return String(Math.round(n * 1000) / 1000);
}

function downloadSvgEl(svg: SVGElement | null, filename: string) {
  if (!svg) return;
  const clone = svg.cloneNode(true) as SVGElement;
  if (!clone.getAttribute("xmlns")) clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const blob = new Blob([clone.outerHTML], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/* ============================================================
   Plot — interactive multi-curve plotter with hover probe
   ============================================================ */
const W = 520;
const H = 340;
const PAD = { l: 46, r: 14, t: 14, b: 30 };
const CURVE_COLORS = ["var(--accent-2)", "var(--accent)", "var(--accent-3)"];

export function PlotBlock({ body }: { body: string }) {
  const parsed = useMemo(() => parsePlot(body), [body]);
  const label = parsed.label || undefined;
  const [params, setParams] = useState<Param[]>(() => parsed.params);
  const [showDeriv, setShowDeriv] = useState(false);
  const [showRiemann, setShowRiemann] = useState(false);
  const [probe, setProbe] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    setParams(parsed.params);
  }, [parsed.params]);

  const compiledCurves = useMemo(
    () =>
      parsed.curves
        .map((c, idx) => ({
          name: c.name,
          expr: c.expr,
          fn: tryCompile(c.expr),
          color: CURVE_COLORS[idx % CURVE_COLORS.length],
        }))
        .filter((c) => c.fn !== null) as { name: string; expr: string; fn: Fn; color: string }[],
    [parsed.curves],
  );

  const fn = compiledCurves[0]?.fn ?? null;
  const dfn = useMemo(() => numericDerivative(parsed.expr), [parsed.expr]);

  const vars = useMemo(() => {
    const v: Record<string, number> = {};
    for (const p of params) v[p.name] = p.value;
    return v;
  }, [params]);

  const xMin = vars.xmin ?? -10;
  const xMax = vars.xmax ?? 10;

  const { yLo, yHi } = useMemo(() => {
    const N = 420;
    const ys: number[] = [];
    const ds: number[] = [];
    if (!compiledCurves.length) return { yLo: -10, yHi: 10 };
    for (let i = 0; i <= N; i++) {
      const x = xMin + ((xMax - xMin) * i) / N;
      for (const c of compiledCurves) {
        const y = c.fn({ ...vars, x });
        if (Number.isFinite(y)) ys.push(y);
      }
      if (dfn && showDeriv) {
        const dy = dfn(x, vars);
        if (Number.isFinite(dy)) ds.push(dy);
      }
    }
    const asc = (a: number[]) => [...a].sort((p, q) => p - q);
    const pick = (a: number[], q: number, fallback: number) =>
      a.length ? a[Math.min(a.length - 1, Math.max(0, Math.floor(q * a.length)))] : fallback;
    let lo = pick(asc(ys), 0.02, -5);
    let hi = pick(asc(ys), 0.98, 5);
    if (ds.length) {
      lo = Math.min(lo, pick(asc(ds), 0.02, lo));
      hi = Math.max(hi, pick(asc(ds), 0.98, hi));
    }
    if (hi - lo < 1e-9) {
      lo -= 1;
      hi += 1;
    }
    const span = hi - lo;
    return { yLo: lo - span * 0.12, yHi: hi + span * 0.12 };
  }, [compiledCurves, dfn, vars, xMin, xMax, showDeriv]);

  const sy = (y: number) => PAD.t + (1 - (y - yLo) / (yHi - yLo)) * (H - PAD.t - PAD.b);
  const sx = (x: number) => PAD.l + ((x - xMin) / (xMax - xMin)) * (W - PAD.l - PAD.r);

  const curvePaths = useMemo(() => {
    const N = 480;
    return compiledCurves.map((c) => {
      const seg: string[] = [];
      let open = false;
      for (let i = 0; i <= N; i++) {
        const x = xMin + ((xMax - xMin) * i) / N;
        const y = c.fn({ ...vars, x });
        if (!Number.isFinite(y) || Math.abs(y) > 1e6) {
          open = false;
          continue;
        }
        const py = sy(y);
        if (py < -2000 || py > 2000) {
          open = false;
          continue;
        }
        seg.push(`${open ? "L" : "M"}${sx(x).toFixed(1)},${py.toFixed(1)}`);
        open = true;
      }
      return { ...c, d: seg.join(" ") };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compiledCurves, vars, xMin, xMax, yLo, yHi]);

  const dPath = useMemo(() => {
    if (!dfn || !showDeriv) return "";
    const N = 480;
    const seg: string[] = [];
    for (let i = 0; i <= N; i++) {
      const x = xMin + ((xMax - xMin) * i) / N;
      const y = dfn(x, vars);
      if (!Number.isFinite(y)) continue;
      seg.push(`${seg.length ? "L" : "M"}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`);
    }
    return seg.join(" ");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dfn, vars, xMin, xMax, yLo, yHi, showDeriv]);

  const riemann = useMemo(() => {
    if (!fn || !showRiemann) return null;
    const a = vars.a0 ?? Math.min(xMin, 0);
    const b = vars.b0 ?? Math.max(xMax / 2, 1);
    const n = 24;
    const dx = (b - a) / n;
    let total = 0;
    const bars: { x: number; h: number }[] = [];
    for (let i = 0; i < n; i++) {
      const x = a + i * dx + dx / 2;
      const y = fn({ ...vars, x });
      if (!Number.isFinite(y)) continue;
      total += y * dx;
      bars.push({ x: a + i * dx, h: y });
    }
    return { bars, dx, total, a, b };
  }, [fn, vars, showRiemann, xMin, xMax]);

  const xTicks = useMemo(() => niceTicks(xMin, xMax, 8), [xMin, xMax]);
  const yTicks = useMemo(() => niceTicks(yLo, yHi, 6), [yLo, yHi]);

  const probed = probe != null && fn ? fn({ ...vars, x: probe }) : null;
  const slope = probe != null && dfn ? dfn(probe, vars) : null;

  const updateProbeFromClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const svgX = ((clientX - rect.left) / rect.width) * W;
    const t = (svgX - PAD.l) / (W - PAD.l - PAD.r);
    if (t < 0 || t > 1) return setProbe(null);
    const xVal = xMin + t * (xMax - xMin);
    setProbe(Math.round(xVal * 100) / 100);
  };

  if (!fn)
    return (
      <figure className="my-5 overflow-hidden rounded-lg border border-line bg-paper2 px-4 py-4">
        <figcaption className="smallcaps mb-2 text-ink3">figure</figcaption>
        <p className="font-mono text-[12px] text-err">
          Couldn't read the expression. Example: <code>f(x) = a*x^2 + b*x + c</code>.
        </p>
      </figure>
    );

  return (
    <figure className="my-6 overflow-hidden rounded-lg border border-line bg-paper2">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <span className="smallcaps text-ink3">figure · interactive</span>
        <div className="flex items-center gap-2.5">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            {curvePaths.map((c) => (
              <span key={c.name} className="inline-flex items-center gap-1 text-ink2">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: c.color }} />
                {c.name} = {c.expr}
              </span>
            ))}
          </div>
          <button
            title="Download SVG"
            onClick={() => downloadSvgEl(svgRef.current, "plot.svg")}
            className="focus-ring rounded p-1 text-ink3 hover:text-ink"
          >
            <Download size={12} />
          </button>
        </div>
      </figcaption>

      <div className="drafting-plate px-2 pt-2">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="mx-auto block w-full max-w-[600px] cursor-crosshair select-none touch-none"
          role="img"
          onMouseMove={(e) => updateProbeFromClientX(e.clientX)}
          onMouseLeave={() => setProbe(null)}
          onTouchMove={(e) => {
            if (e.touches[0]) updateProbeFromClientX(e.touches[0].clientX);
          }}
        >
          {xTicks.map((t) => (
            <line key={"gx" + t} x1={sx(t)} y1={PAD.t} x2={sx(t)} y2={H - PAD.b} className="stroke-line" strokeWidth="1" />
          ))}
          {yTicks.map((t) => (
            <line key={"gy" + t} x1={PAD.l} y1={sy(t)} x2={W - PAD.r} y2={sy(t)} className="stroke-line" strokeWidth="1" />
          ))}
          {xMin <= 0 && xMax >= 0 && (
            <line x1={sx(0)} y1={PAD.t} x2={sx(0)} y2={H - PAD.b} className="stroke-linehard" strokeWidth="1.4" />
          )}
          {yLo <= 0 && yHi >= 0 && (
            <line x1={PAD.l} y1={sy(0)} x2={W - PAD.r} y2={sy(0)} className="stroke-linehard" strokeWidth="1.4" />
          )}
          {xTicks.map((t) => (
            <text key={"tx" + t} x={sx(t)} y={H - PAD.b + 13} textAnchor="middle" className="fill-ink3" style={{ fontSize: 9, fontFamily: "var(--font-mono)" }}>
              {tickFormat(t)}
            </text>
          ))}
          {yTicks.map((t) => (
            <text key={"ty" + t} x={PAD.l - 6} y={sy(t) + 3} textAnchor="end" className="fill-ink3" style={{ fontSize: 9, fontFamily: "var(--font-mono)" }}>
              {tickFormat(t)}
            </text>
          ))}

          {riemann?.bars.map((b, i) => (
            <rect
              key={i}
              x={sx(b.x)}
              y={Math.min(sy(b.h), sy(0))}
              width={Math.max(1, sx(b.x + riemann.dx) - sx(b.x) - 1)}
              height={Math.abs(sy(b.h) - sy(0))}
              fill="var(--accent-3)"
              opacity="0.3"
            />
          ))}

          {dPath && <path d={dPath} fill="none" stroke="var(--accent-3)" strokeWidth="1.6" strokeDasharray="4 3" />}

          {curvePaths.map((c) => (
            <path key={c.name} d={c.d} fill="none" stroke={c.color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          ))}

          {probe != null && (
            <g>
              <line x1={sx(probe)} y1={PAD.t} x2={sx(probe)} y2={H - PAD.b} stroke="var(--ink-3)" strokeWidth="1" strokeDasharray="3 3" />
              {probed != null && Number.isFinite(probed) && slope != null && Number.isFinite(slope) && Math.abs(slope) < 50 && (() => {
                const d = (xMax - xMin) * 0.055;
                return (
                  <line
                    x1={sx(probe - d)}
                    y1={sy(probed - slope * d)}
                    x2={sx(probe + d)}
                    y2={sy(probed + slope * d)}
                    stroke="var(--accent)"
                    strokeWidth="1.7"
                  />
                );
              })()}
              {curvePaths.map((c) => {
                const y = c.fn({ ...vars, x: probe });
                return Number.isFinite(y) ? (
                  <circle key={c.name} cx={sx(probe)} cy={sy(y)} r="3.8" fill={c.color} stroke="var(--paper)" strokeWidth="1.2" />
                ) : null;
              })}
            </g>
          )}
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-4 py-2 font-mono text-[11.5px]">
        {probe != null ? (
          <>
            <span className="text-ink3">
              x = <span className="text-ink">{tickFormat(probe)}</span>
            </span>
            {curvePaths.map((c) => {
              const y = c.fn({ ...vars, x: probe });
              return (
                <span key={c.name} className="text-ink3">
                  {c.name} = <span style={{ color: c.color }}>{Number.isFinite(y) ? tickFormat(y) : "undefined"}</span>
                </span>
              );
            })}
            {slope != null && Number.isFinite(slope) && (
              <span className="text-ink3">
                slope = <span className="text-accent">{tickFormat(slope)}</span>
              </span>
            )}
          </>
        ) : (
          <span className="text-ink3">hover the graph to read values &amp; tangent slope</span>
        )}
        {riemann && (
          <span className="text-ink3">
            Σ area ≈ <span className="text-accent3">{tickFormat(riemann.total)}</span>
          </span>
        )}
      </div>

      <div className="space-y-2.5 px-4 py-3">
        {params.filter((p) => !p.fixed && p.name !== "x").map((p) => (
          <div key={p.name}>
            <div className="mb-1 flex items-baseline justify-between">
              <span className="font-mono text-[11.5px] text-ink2">{p.name}</span>
              <span className="font-mono text-[11.5px] text-accent">{tickFormat(p.value)}</span>
            </div>
            <input
              type="range"
              min={p.min}
              max={p.max}
              step={p.step}
              value={p.value}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setParams((ps) => ps.map((x) => (x.name === p.name ? { ...x, value: v } : x)));
              }}
              className="w-full cursor-pointer"
            />
          </div>
        ))}

        <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1">
          {dfn && <Check label="show derivative" on={showDeriv} set={setShowDeriv} />}
          <Check label="show area (Riemann)" on={showRiemann} set={setShowRiemann} />
          {probe != null && (
            <button onClick={() => setProbe(null)} className="focus-ring rounded text-[11.5px] text-ink3 hover:text-ink">
              clear probe
            </button>
          )}
        </div>
      </div>

      <figcaption className="border-t border-line px-4 py-2 text-[12.5px] italic text-ink3">
        {label ?? "Move the sliders. Predict what will change before you move one, then check yourself."}
      </figcaption>
    </figure>
  );
}

function Check({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <button onClick={() => set(!on)} className="focus-ring flex items-center gap-1.5 text-[11.5px] text-ink2 hover:text-ink">
      <span
        className="inline-block h-[11px] w-[11px] rounded-sm border"
        style={{
          borderColor: on ? "var(--accent-2)" : "var(--line-hard)",
          background: on ? "var(--accent-2)" : "transparent",
        }}
      />
      <span className={on ? "text-accent2" : ""}>{label}</span>
    </button>
  );
}

function niceTicks(lo: number, hi: number, count: number) {
  const span = hi - lo;
  if (span <= 0) return [];
  const rawStep = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const step = (norm >= 5 ? 10 : norm >= 2 ? 5 : norm >= 1 ? 2 : 1) * mag;
  const start = Math.ceil(lo / step) * step;
  const out: number[] = [];
  for (let v = start; v <= hi + step * 0.001; v += step) out.push(Math.round(v / step) * step);
  return out;
}

function numericDerivative(expr: string): ((x: number, vars: Record<string, number>) => number) | null {
  const f = tryCompile(expr);
  if (!f) return null;
  const h = 1e-5;
  return (x, v) => {
    const a = f({ ...v, x: x + h });
    const b = f({ ...v, x: x - h });
    const d = (a - b) / (2 * h);
    return Number.isFinite(d) ? d : NaN;
  };
}

/* ============================================================
   Diagram — topological layout, boundary arrows, zero clipping
   ============================================================ */
interface DNode {
  id: string;
  note?: string;
  terminal?: boolean;
}
interface DEdge {
  from: string;
  to: string;
  dashed?: boolean;
  label?: string;
}

function isMermaidSyntax(body: string) {
  return /^\s*(flowchart|graph\s+(TD|TB|LR|RL|BT)|sequenceDiagram|classDiagram|stateDiagram|erDiagram|mindmap|pie|gantt|gitGraph)\b/im.test(
    body,
  );
}

function mergeNode(map: Map<string, DNode>, n: DNode) {
  if (!n.id) return;
  const prev = map.get(n.id);
  map.set(n.id, {
    id: n.id,
    note: n.note ?? prev?.note,
    terminal: n.terminal || prev?.terminal,
  });
}

function rectBorderPoint(cx: number, cy: number, bw: number, bh: number, tx: number, ty: number) {
  const dx = tx - cx;
  const dy = ty - cy;
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return { x: cx, y: cy };
  const hw = bw / 2;
  const hh = bh / 2;
  const sx = Math.abs(dx) > 1e-6 ? hw / Math.abs(dx) : Infinity;
  const sy = Math.abs(dy) > 1e-6 ? hh / Math.abs(dy) : Infinity;
  const s = Math.min(sx, sy);
  return { x: cx + dx * s, y: cy + dy * s };
}

export function DiagramBlock({ body }: { body: string }) {
  if (isMermaidSyntax(body)) {
    return <MermaidBlock code={body} />;
  }
  return <FlowDiagramBlock body={body} />;
}

function FlowDiagramBlock({ body }: { body: string }) {
  const uid = useId().replace(/:/g, "");
  const svgRef = useRef<SVGSVGElement>(null);

  const caption = useMemo(
    () => /^\s*(label|caption|title)\s*:\s*(.+)$/im.exec(body)?.[2]?.trim() ?? "",
    [body],
  );

  const items = useMemo(() => {
    const nodes = new Map<string, DNode>();
    const edges: DEdge[] = [];
    const SEP = /\s*(->|=>|---|--)\s*/;

    for (const raw of body.split("\n").map((l) => l.trim()).filter(Boolean)) {
      if (/^(label|caption|title|direction)\s*:/i.test(raw)) continue;

      if (SEP.test(raw)) {
        const parts = raw.split(SEP).filter((p) => p !== undefined && p !== "");
        for (let i = 1; i + 1 < parts.length; i += 2) {
          const arrow = parts[i];
          const la = cleanNodeToken(parts[i - 1] ?? "");
          const lb = cleanNodeToken(parts[i + 1] ?? "");
          if (!la.id || !lb.id) continue;
          mergeNode(nodes, la);
          mergeNode(nodes, lb);
          const dashed = arrow === "---" || arrow === "--";
          edges.push({ from: la.id, to: lb.id, dashed });
        }
        continue;
      }

      const n = cleanNodeToken(raw);
      if (n.id) mergeNode(nodes, n);
    }
    return { list: [...nodes.values()], edges };
  }, [body]);

  const layout = useMemo(() => {
    const { list, edges } = items;
    if (!list.length) return { pos: new Map<string, { x: number; y: number }>(), cols: 1, rows: 1, vertical: false };

    const ids = list.map((n) => n.id);
    const inDeg = new Map<string, number>();
    const adj = new Map<string, string[]>();
    for (const id of ids) {
      inDeg.set(id, 0);
      adj.set(id, []);
    }
    for (const e of edges) {
      if (e.from === e.to) continue;
      adj.get(e.from)?.push(e.to);
      inDeg.set(e.to, (inDeg.get(e.to) ?? 0) + 1);
    }

    // Topological layer assignment (handles cycles gracefully)
    const layer = new Map<string, number>();
    const roots = ids.filter((id) => (inDeg.get(id) ?? 0) === 0);
    const queue: string[] = roots.length ? [...roots] : [ids[0]];
    for (const r of queue) layer.set(r, 0);

    const visited = new Set<string>();
    while (queue.length) {
      const cur = queue.shift()!;
      if (visited.has(cur)) continue;
      visited.add(cur);
      const curLayer = layer.get(cur) ?? 0;
      for (const nxt of adj.get(cur) ?? []) {
        const prev = layer.get(nxt);
        if (prev === undefined || prev < curLayer + 1) {
          if (!visited.has(nxt)) layer.set(nxt, curLayer + 1);
        }
        if (!visited.has(nxt)) queue.push(nxt);
      }
    }
    let maxL = 0;
    for (const id of ids) {
      if (!layer.has(id)) layer.set(id, 0);
      maxL = Math.max(maxL, layer.get(id)!);
    }

    const byLayer = new Map<number, string[]>();
    for (const id of ids) {
      const l = layer.get(id) ?? 0;
      (byLayer.get(l) ?? byLayer.set(l, []).get(l)!).push(id);
    }

    const numLayers = maxL + 1;
    const maxPerLayer = Math.max(...[...byLayer.values()].map((arr) => arr.length), 1);
    const forceVert = /^\s*direction\s*:\s*(down|vertical|column)/im.test(body);
    const forceHoriz = /^\s*direction\s*:\s*(right|horizontal|row)/im.test(body);
    const vertical = forceVert || (!forceHoriz && (numLayers > 3 || maxPerLayer > 1));

    const pos = new Map<string, { x: number; y: number }>();
    if (vertical) {
      // Layers run top -> bottom; nodes in same layer spread left -> right
      for (let l = 0; l < numLayers; l++) {
        const row = byLayer.get(l) ?? [];
        const offset = (maxPerLayer - row.length) / 2;
        row.forEach((id, idx) => pos.set(id, { x: offset + idx, y: l }));
      }
      return { pos, cols: maxPerLayer, rows: numLayers, vertical: true };
    } else {
      // Layers run left -> right; nodes in same layer stack vertically
      for (let l = 0; l < numLayers; l++) {
        const col = byLayer.get(l) ?? [];
        const offset = (maxPerLayer - col.length) / 2;
        col.forEach((id, idx) => pos.set(id, { x: l, y: offset + idx }));
      }
      return { pos, cols: numLayers, rows: maxPerLayer, vertical: false };
    }
  }, [items, body]);

  if (!items.list.length) return null;

  const CW = 172;
  const CH = 48;
  const GAPX = 48;
  const GAPY = 44;
  const MARGIN = 36;
  const innerW = layout.cols * CW + Math.max(0, layout.cols - 1) * GAPX;
  const innerH = layout.rows * CH + Math.max(0, layout.rows - 1) * GAPY;
  const W_BOX = innerW + MARGIN * 2;
  const H_BOX = innerH + MARGIN * 2 + 18;

  const boxCenter = (id: string) => {
    const p = layout.pos.get(id) ?? { x: 0, y: 0 };
    return {
      cx: MARGIN + p.x * (CW + GAPX) + CW / 2,
      cy: MARGIN + p.y * (CH + GAPY) + CH / 2,
    };
  };

  const markerId = `arrow-${uid}`;

  return (
    <figure className="my-6 overflow-hidden rounded-lg border border-line bg-paper2">
      <figcaption className="flex items-baseline justify-between border-b border-line px-4 py-2.5">
        <span className="smallcaps text-ink3">figure · diagram</span>
        <div className="flex items-center gap-2">
          <span className="text-[11.5px] text-ink3">
            {items.list.length} parts{layout.vertical ? " · top to bottom" : ""}
          </span>
          <button
            title="Download SVG"
            onClick={() => downloadSvgEl(svgRef.current, "diagram.svg")}
            className="focus-ring rounded p-1 text-ink3 hover:text-ink"
          >
            <Download size={12} />
          </button>
        </div>
      </figcaption>
      <div className="drafting-plate overflow-x-auto px-3 py-4">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W_BOX} ${H_BOX}`}
          style={{ maxWidth: Math.max(W_BOX, 320), maxHeight: 460, width: "100%", height: "auto" }}
          className="mx-auto block"
        >
          <defs>
            <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
              <path d="M0,1 L9,5 L0,9 z" fill="var(--ink-2)" />
            </marker>
          </defs>

          {/* Nodes first, edges drawn with boundary endpoints so arrowheads stay crisp */}
          {items.list.map((n) => {
            const { cx, cy } = boxCenter(n.id);
            const x = cx - CW / 2;
            const y = cy - CH / 2;
            const rx = n.terminal ? CH / 2 : 6;
            return (
              <g key={n.id}>
                <rect x={x} y={y} width={CW} height={CH} rx={rx} fill="var(--paper)" stroke="var(--line-hard)" strokeWidth="1.2" />
                <foreignObject x={x + 8} y={y + 4} width={CW - 16} height={CH - 8}>
                  <div
                    style={{
                      fontFamily: "var(--font-text)",
                      fontSize: 12,
                      lineHeight: 1.25,
                      color: "var(--ink)",
                      textAlign: "center",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      height: "100%",
                      overflow: "hidden",
                    }}
                  >
                    {n.id}
                  </div>
                </foreignObject>
                {n.note && (
                  <text
                    x={cx}
                    y={y + CH + 15}
                    textAnchor="middle"
                    className="fill-accent"
                    style={{ fontSize: 10, fontFamily: "var(--font-text)", fontStyle: "italic" }}
                  >
                    {n.note.length > 44 ? n.note.slice(0, 42) + "…" : n.note}
                  </text>
                )}
              </g>
            );
          })}

          {items.edges.map((e, i) => {
            const aPos = layout.pos.get(e.from);
            const bPos = layout.pos.get(e.to);
            if (!aPos || !bPos) return null;
            const a = boxCenter(e.from);
            const b = boxCenter(e.to);
            const isBack = layout.vertical ? bPos.y < aPos.y : bPos.x < aPos.x;

            if (isBack) {
              // Route feedback arcs cleanly around the outside so lines never cross boxes
              const start = rectBorderPoint(a.cx, a.cy, CW, CH, a.cx + 100, a.cy);
              const end = rectBorderPoint(b.cx, b.cy, CW, CH, b.cx + 100, b.cy);
              const ctrlX = Math.max(start.x, end.x) + 42;
              const ctrlY = (start.y + end.y) / 2;
              return (
                <path
                  key={i}
                  d={`M${start.x.toFixed(1)},${start.y.toFixed(1)} Q${ctrlX.toFixed(1)},${ctrlY.toFixed(1)} ${end.x.toFixed(1)},${end.y.toFixed(1)}`}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="1.3"
                  strokeDasharray="4 3"
                  markerEnd={`url(#${markerId})`}
                />
              );
            }

            const start = rectBorderPoint(a.cx, a.cy, CW + 2, CH + 2, b.cx, b.cy);
            const end = rectBorderPoint(b.cx, b.cy, CW + 4, CH + 4, a.cx, a.cy);
            return (
              <line
                key={i}
                x1={start.x}
                y1={start.y}
                x2={end.x}
                y2={end.y}
                stroke="var(--ink-2)"
                strokeWidth="1.35"
                markerEnd={e.dashed ? undefined : `url(#${markerId})`}
                strokeDasharray={e.dashed ? "4 3" : undefined}
              />
            );
          })}
        </svg>
      </div>
      {!!caption && <figcaption className="border-t border-line px-4 py-2 text-[12.5px] italic text-ink3">{caption}</figcaption>}
    </figure>
  );
}

function cleanNodeToken(s?: string): DNode {
  let t = String(s ?? "").trim();
  if (!t) return { id: "" };
  const noteMatch = /note:\s*(.+)$/i.exec(t);
  const note = noteMatch?.[1]?.trim();
  t = t.replace(/note:\s*.+$/i, "").trim();

  let terminal = false;
  if (/^\(\s*--?/.test(t) || (/^\(/.test(t) && /\)$/.test(t))) {
    terminal = true;
    t = t.replace(/^\(\s*--?/, "").replace(/-*\s*\)$/, "").trim();
  } else if (/^\[/.test(t) && /\]/.test(t)) {
    t = t.replace(/^\[/, "").replace(/\]$/, "").trim();
  } else {
    t = t.replace(/^\[|\]$/g, "").trim();
  }

  if (!t || t.length > 64 || !/\S/.test(t)) return { id: "" };
  return { id: t, note, terminal };
}

/* ============================================================
   Mermaid — loads local /vendor/mermaid.min.js first, CDN fallback
   ============================================================ */
declare global {
  interface Window {
    mermaid?: any;
  }
}

let mermaidLoader: Promise<any> | null = null;
function loadMermaid(): Promise<any> {
  if (typeof window !== "undefined" && window.mermaid) return Promise.resolve(window.mermaid);
  if (mermaidLoader) return mermaidLoader;
  mermaidLoader = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "/vendor/mermaid.min.js";
    s.async = true;
    s.onload = () => {
      if (window.mermaid) return resolve(window.mermaid);
      mermaidLoader = null;
      reject(new Error("Mermaid global missing"));
    };
    s.onerror = async () => {
      try {
        const url = "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs";
        const mod = await import(/* @vite-ignore */ url);
        resolve(mod.default);
      } catch (err) {
        mermaidLoader = null;
        reject(err);
      }
    };
    document.head.appendChild(s);
  });
  return mermaidLoader;
}

function sanitizeMermaidCode(raw: string): string {
  // Quote node labels inside [ ... ] if they contain parentheses or special characters that trip Mermaid's parser
  return raw
    .trim()
    .replace(/\[([^\]"]*[()][^\]"]*)\]/g, (_m, inner) => `["${inner.replace(/"/g, "'")}"]`);
}

export function MermaidBlock({ code }: { code: string }) {
  const s = useStore();
  const id = useId().replace(/:/g, "");
  const [svg, setSvg] = useState<string>("");
  const [err, setErr] = useState<string>("");
  const [showSrc, setShowSrc] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);

  const themeKey = `${s.settings.theme}:${s.settings.appearance?.font}:${s.settings.appearance?.accentOverride}:${s.settings.appearance?.accent2Override}:${s.settings.appearance?.paperOverride}:${s.settings.appearance?.inkOverride}`;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const mermaid = await loadMermaid();
        const cs = getComputedStyle(document.documentElement);
        const cssVar = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
        mermaid.initialize({
          startOnLoad: false,
          suppressErrorRendering: true,
          securityLevel: "loose",
          theme: "base",
          themeVariables: {
            background: cssVar("--paper-2", "#f4efe4"),
            primaryColor: cssVar("--paper", "#fdfaf3"),
            primaryTextColor: cssVar("--ink", "#1b1915"),
            primaryBorderColor: cssVar("--accent-2", "#0f6259"),
            lineColor: cssVar("--ink-3", "#6b6356"),
            secondaryColor: cssVar("--rail", "#f2ece0"),
            tertiaryColor: cssVar("--paper-2", "#f4efe4"),
            fontFamily: cssVar("--font-text", "Newsreader, Georgia, serif"),
          },
        });
        let rendered: { svg: string };
        try {
          rendered = await mermaid.render(`m-${id}-${Date.now()}`, code.trim());
        } catch {
          rendered = await mermaid.render(`m-${id}-s-${Date.now()}`, sanitizeMermaidCode(code));
        }
        if (!cancelled) {
          setSvg(rendered.svg);
          setErr("");
        }
      } catch (e: any) {
        if (!cancelled) setErr(String(e?.message || e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, id, themeKey]);

  return (
    <figure className="my-6 overflow-hidden rounded-lg border border-line bg-paper2">
      <figcaption className="flex items-center justify-between border-b border-line px-4 py-2">
        <span className="smallcaps text-ink3">figure · mermaid</span>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowSrc((v) => !v)} className="focus-ring text-[11px] text-ink3 hover:text-ink">
            {showSrc ? "diagram" : "source"}
          </button>
          {svg && (
            <button
              title="Download SVG"
              onClick={() => downloadSvgEl(hostRef.current?.querySelector("svg") ?? null, "mermaid-diagram.svg")}
              className="focus-ring rounded p-1 text-ink3 hover:text-ink"
            >
              <Download size={12} />
            </button>
          )}
        </div>
      </figcaption>
      {showSrc ? (
        <pre className="thin overflow-x-auto">{code}</pre>
      ) : err ? (
        <div className="p-3">
          <p className="mb-2 text-[12px] text-err">Couldn't render Mermaid diagram: {err}</p>
          <pre className="thin overflow-x-auto">{code}</pre>
        </div>
      ) : svg ? (
        <div ref={hostRef} className="overflow-x-auto px-3 py-4 [&_svg]:mx-auto [&_svg]:max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <div className="p-5 text-center text-[12px] italic text-ink3">Drawing diagram…</div>
      )}
    </figure>
  );
}

/* ============================================================
   Raw SVG figure — ensures responsive viewBox and sanitizes scripts
   ============================================================ */
function sanitizeSvg(raw: string): string {
  const m = /<svg[\s\S]*?<\/svg>/i.exec(raw);
  if (!m) return "";
  let svg = m[0]
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
  if (!/viewBox\s*=/i.test(svg)) {
    const w = /width\s*=\s*["'](\d+)/i.exec(svg)?.[1] ?? "560";
    const h = /height\s*=\s*["'](\d+)/i.exec(svg)?.[1] ?? "320";
    svg = svg.replace(/<svg/i, `<svg viewBox="0 0 ${w} ${h}"`);
  }
  return svg;
}

export function SvgFigureBlock({ code }: { code: string }) {
  const safe = useMemo(() => sanitizeSvg(code), [code]);
  const hostRef = useRef<HTMLDivElement>(null);
  if (!safe) return <CodeBlock code={code} lang="svg" />;
  return (
    <figure className="my-6 overflow-hidden rounded-lg border border-line bg-paper2">
      <figcaption className="flex items-center justify-between border-b border-line px-4 py-2">
        <span className="smallcaps text-ink3">figure · illustration</span>
        <button
          title="Download SVG"
          onClick={() => downloadSvgEl(hostRef.current?.querySelector("svg") ?? null, "figure.svg")}
          className="focus-ring rounded p-1 text-ink3 hover:text-ink"
        >
          <Download size={12} />
        </button>
      </figcaption>
      <div
        ref={hostRef}
        className="overflow-x-auto px-4 py-4 [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-h-[460px] [&_svg]:max-w-full"
        dangerouslySetInnerHTML={{ __html: safe }}
      />
    </figure>
  );
}

/* ============================================================
   AI Image Generation Block (```image ... ```)
   ============================================================ */
const imageCache = new Map<string, { kind: "raster" | "svg"; dataUrl: string; svg?: string; model?: string }>();

export function ImageGenBlock({ prompt }: { prompt: string }) {
  const s = useStore();
  const cleanPrompt = prompt.trim();
  const [visual, setVisual] = useState(() => imageCache.get(cleanPrompt) ?? null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const run = async () => {
    if (!cleanPrompt || loading) return;
    setLoading(true);
    setErr("");
    try {
      const res = await s.generateImage(cleanPrompt, false);
      imageCache.set(cleanPrompt, res);
      setVisual(res);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <figure className="my-6 overflow-hidden rounded-lg border border-line bg-paper2">
      <figcaption className="flex items-center justify-between gap-2 border-b border-line px-4 py-2">
        <span className="smallcaps text-ink3">figure · illustration</span>
        <div className="flex items-center gap-2">
          {visual?.model && <span className="font-mono text-[10px] text-ink3">{visual.model}</span>}
          {visual && (
            <a
              href={visual.dataUrl}
              download={`illustration.${visual.kind === "svg" ? "svg" : "png"}`}
              title="Download image"
              className="focus-ring rounded p-1 text-ink3 hover:text-ink"
            >
              <Download size={12} />
            </a>
          )}
        </div>
      </figcaption>

      <div className="p-4">
        {visual ? (
          visual.kind === "svg" && visual.svg ? (
            <div
              className="overflow-x-auto [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-h-[420px] [&_svg]:max-w-full"
              dangerouslySetInnerHTML={{ __html: sanitizeSvg(visual.svg) }}
            />
          ) : (
            <img src={visual.dataUrl} alt={cleanPrompt} className="mx-auto max-h-[440px] rounded border border-line object-contain" />
          )
        ) : (
          <div className="flex flex-col items-start gap-2.5">
            <p className="text-[13px] italic leading-relaxed text-ink2">{cleanPrompt}</p>
            {err && <p className="text-[12px] text-err">{err}</p>}
            <button
              onClick={run}
              disabled={loading}
              className="focus-ring inline-flex items-center gap-2 rounded-md border border-linehard bg-paper px-3 py-1.5 text-[12px] text-ink hover:border-accent hover:text-accent disabled:opacity-50"
            >
              {loading ? <Loader2 size={13} className="animate-spin" /> : err ? <RefreshCw size={13} /> : <ImageIcon size={13} />}
              {loading ? "Generating illustration…" : err ? "Retry illustration" : "Generate illustration"}
            </button>
          </div>
        )}
      </div>

      {visual && <figcaption className="border-t border-line px-4 py-2 text-[12px] italic text-ink3">{cleanPrompt}</figcaption>}
    </figure>
  );
}

export function FigurePlaceholder({ kind }: { kind: string }) {
  const label =
    kind === "plot" || kind === "graph" || kind === "figure"
      ? "Plotting curve…"
      : kind === "mermaid" || kind === "diagram" || kind === "flow" || kind === "map"
        ? "Sketching diagram…"
        : kind === "image" || kind === "illustration"
          ? "Preparing illustration prompt…"
          : "Composing figure…";
  return (
    <figure className="my-5 overflow-hidden rounded-lg border border-line bg-paper2 px-4 py-4">
      <div className="flex items-center gap-2.5">
        <Loader2 size={14} className="animate-spin text-accent2" />
        <span className="smallcaps text-ink3">figure</span>
        <span className="text-[12.5px] italic text-ink2">{label}</span>
      </div>
    </figure>
  );
}

export function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const lines = code.split("\n").length;
  return (
    <div className="my-5 overflow-hidden rounded-lg border border-line bg-paper2">
      <div className="flex items-baseline justify-between border-b border-line px-3 py-1.5">
        <span className="smallcaps text-ink3">{lang || "code"}</span>
        <span className="font-mono text-[10px] text-ink3">{lines} lines</span>
      </div>
      <pre className="thin overflow-x-auto">{code}</pre>
    </div>
  );
}

export type { Fn };
