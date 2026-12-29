import { useMemo, useState } from "react";
import { tryCompile, parsePlot, type Fn, type Param } from "../lib/math";

/* ============================================================
   Number formatting
   ============================================================ */
function tickFormat(n: number) {
  if (Math.abs(n) >= 1e5 || (Math.abs(n) < 1e-4 && n !== 0)) return n.toExponential(1).replace("e", "e");
  if (Number.isInteger(n)) return String(n);
  return String(Math.round(n * 1000) / 1000);
}

/* ============================================================
   Plot — an interactive graph with draggable parameters
   ============================================================ */
const W = 520;
const H = 340;
const PAD = { l: 46, r: 14, t: 14, b: 30 };

export function PlotBlock({ body }: { body: string }) {
  const parsed = useMemo(() => parsePlot(body), [body]);
  const label = parsed.label || undefined;
  const [params, setParams] = useState<Param[]>(() => parsed.params);
  const [showDeriv, setShowDeriv] = useState(false);
  const [showRiemann, setShowRiemann] = useState(false);
  const [probe, setProbe] = useState<number | null>(null);

  const fn = useMemo(() => tryCompile(parsed.expr), [parsed.expr]);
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
    if (!fn) return { yLo: -10, yHi: 10 };
    for (let i = 0; i <= N; i++) {
      const x = xMin + ((xMax - xMin) * i) / N;
      const y = fn({ ...vars, x });
      if (Number.isFinite(y)) ys.push(y);
      if (dfn && showDeriv) {
        const dy = dfn(x, vars);
        if (Number.isFinite(dy)) ds.push(dy);
      }
    }
    // Robust range: asymptotes produce absurd values, so trim the outer 2%
    // from each tail before fitting the viewport.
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
  }, [fn, dfn, vars, xMin, xMax, showDeriv]);

  const polyline = useMemo(() => {
    if (!fn) return "";
    const N = 480;
    const seg: string[] = [];
    let open = false;
    const sx = (x: number) => PAD.l + ((x - xMin) / (xMax - xMin)) * (W - PAD.l - PAD.r);
    const sy = (y: number) => PAD.t + (1 - (y - yLo) / (yHi - yLo)) * (H - PAD.t - PAD.b);
    for (let i = 0; i <= N; i++) {
      const x = xMin + ((xMax - xMin) * i) / N;
      const y = fn({ ...vars, x });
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
    return seg.join(" ");
  }, [fn, vars, xMin, xMax, yLo, yHi]);

  const dPath = useMemo(() => {
    if (!dfn || !showDeriv) return "";
    const N = 480;
    const seg: string[] = [];
    const sx = (x: number) => PAD.l + ((x - xMin) / (xMax - xMin)) * (W - PAD.l - PAD.r);
    const sy = (y: number) => PAD.t + (1 - (y - yLo) / (yHi - yLo)) * (H - PAD.t - PAD.b);
    for (let i = 0; i <= N; i++) {
      const x = xMin + ((xMax - xMin) * i) / N;
      const y = dfn(x, vars);
      if (!Number.isFinite(y)) continue;
      seg.push(`${seg.length ? "L" : "M"}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`);
    }
    return seg.join(" ");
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

  const sy = (y: number) => PAD.t + (1 - (y - yLo) / (yHi - yLo)) * (H - PAD.t - PAD.b);
  const sx = (x: number) => PAD.l + ((x - xMin) / (xMax - xMin)) * (W - PAD.l - PAD.r);

  const xTicks = useMemo(() => niceTicks(xMin, xMax, 8), [xMin, xMax]);
  const yTicks = useMemo(() => niceTicks(yLo, yHi, 6), [yLo, yHi]);

  const probed = probe != null && fn ? fn({ ...vars, x: probe }) : null;
  const slope = probe != null && dfn ? dfn(probe, vars) : null;

  if (!fn)
    return (
      <figure className="my-5 overflow-hidden rounded-lg border border-line bg-paper2 px-4 py-5">
        <figcaption className="smallcaps mb-2 text-ink3">figure</figcaption>
        <p className="font-mono text-[12px] text-err">
          Couldn't read the expression. Check the syntax — e.g. <code>f(x) = a*x^2 + b*x + c</code>.
        </p>
      </figure>
    );

  return (
    <figure className="my-6 overflow-hidden rounded-lg border border-line bg-paper2">
      <figcaption className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-2.5">
        <span className="smallcaps text-ink3">figure · interactive</span>
        <span className="font-mono text-[11.5px] text-ink2">f(x) = {parsed.expr}</span>
      </figcaption>

      <div className="px-2 pt-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full select-none" role="img">
          {/* grid */}
          {xTicks.map((t) => (
            <line key={"gx" + t} x1={sx(t)} y1={PAD.t} x2={sx(t)} y2={H - PAD.b} className="stroke-line" strokeWidth="1" />
          ))}
          {yTicks.map((t) => (
            <line key={"gy" + t} x1={PAD.l} y1={sy(t)} x2={W - PAD.r} y2={sy(t)} className="stroke-line" strokeWidth="1" />
          ))}
          {/* axes */}
          {xMin <= 0 && xMax >= 0 && (
            <line x1={sx(0)} y1={PAD.t} x2={sx(0)} y2={H - PAD.b} className="stroke-linehard" strokeWidth="1.4" />
          )}
          {yLo <= 0 && yHi >= 0 && (
            <line x1={PAD.l} y1={sy(0)} x2={W - PAD.r} y2={sy(0)} className="stroke-linehard" strokeWidth="1.4" />
          )}
          {/* labels */}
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

          {/* riemann bars */}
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

          {/* derivative */}
          {dPath && <path d={dPath} fill="none" stroke="var(--accent-3)" strokeWidth="1.6" strokeDasharray="4 3" />}

          {/* the function */}
          <path
            d={polyline}
            fill="none"
            stroke="var(--accent-2)"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ filter: "drop-shadow(0 1px 0 var(--paper))" }}
          />

          {/* probe */}
          {probe != null && probed != null && Number.isFinite(probed) && (
            <g>
              <line x1={sx(probe)} y1={PAD.t} x2={sx(probe)} y2={H - PAD.b} stroke="var(--accent)" strokeWidth="1" strokeDasharray="3 3" />
              {slope != null && Number.isFinite(slope) && Math.abs(slope) < 50 && (
                (() => {
                  // tangent at the probe: (x0 - d, y0 - m·d) → (x0 + d, y0 + m·d)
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
                })()
              )}
              <circle cx={sx(probe)} cy={sy(probed)} r="3.6" className="fill-accent" />
            </g>
          )}
        </svg>
      </div>

      {/* readout */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-4 py-2 font-mono text-[11.5px]">
        {probe != null && (
          <>
            <span className="text-ink3">
              x = <span className="text-ink">{tickFormat(probe)}</span>
            </span>
            {probed != null && (
              <span className="text-ink3">
                f(x) = <span className="text-accent2">{Number.isFinite(probed) ? tickFormat(probed) : "undefined"}</span>
              </span>
            )}
            {slope != null && Number.isFinite(slope) && (
              <span className="text-ink3">
                slope = <span className="text-accent">{tickFormat(slope)}</span>
              </span>
            )}
          </>
        )}
        {riemann && (
          <span className="text-ink3">
            Σ area ≈ <span className="text-accent3">{tickFormat(riemann.total)}</span>
          </span>
        )}
        {!probe && <span className="text-ink3">hover the graph to read values</span>}
      </div>

      {/* controls */}
      <div className="space-y-2.5 px-4 py-3">
        {params.filter((p) => !p.fixed).map((p) => (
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
          {dfn && (
            <Check label="show derivative" on={showDeriv} set={setShowDeriv} />
          )}
          <Check label="show area (Riemann)" on={showRiemann} set={setShowRiemann} />
          {probe != null && (
            <button onClick={() => setProbe(null)} className="ring rounded text-[11.5px] text-ink3 hover:text-ink">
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
    <button onClick={() => set(!on)} className="ring flex items-center gap-1.5 text-[11.5px] text-ink2 hover:text-ink">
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

/** Numeric derivative so we can show rate-of-change without symbolic algebra. */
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
   Diagram — flow / structure from plain arrow notation
   ============================================================ */
export function DiagramBlock({ body }: { body: string }) {
  const caption = useMemo(
    () => /^\s*(label|caption|note|title)\s*:\s*(.+)$/im.exec(body)?.[2]?.trim() ?? "",
    [body],
  );
  const items = useMemo(() => {
    const nodes = new Map<string, { id: string; note?: string; terminal?: boolean }>();
    const edges: { from: string; to: string; dashed?: boolean; label?: string }[] = [];
    for (const raw of body.split("\n").map((l) => l.trim()).filter(Boolean)) {
      if (/^(label|caption|note|title)\s*:/i.test(raw)) continue;
      const link = /^(.+?)\s*(-{2,3}>|-{2,3}-)\s*(.+?)$/.exec(raw);
      if (link) {
        const [, a, arrow, b] = link;
        const dashed = arrow.includes("---") && !arrow.includes(">");
        const la = clean(a);
        const lb = clean(b);
        la.id && nodes.set(la.id, la);
        lb.id && nodes.set(lb.id, lb);
        edges.push({ from: la.id ?? a.trim(), to: lb.id ?? b.trim(), dashed, label: lb.note });
        continue;
      }
      const n = clean(raw);
      if (n.id) nodes.set(n.id, n);
    }
    const list = [...nodes.values()];
    const perRow = Math.min(4, Math.max(2, Math.ceil(list.length / Math.ceil(list.length / 4) || 1)));
    return { list, edges, perRow };
  }, [body]);

  const pos = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    items.list.forEach((n, i) => {
      const row = Math.floor(i / items.perRow);
      const col = i % items.perRow;
      map.set(n.id, { x: col, y: row });
    });
    return map;
  }, [items]);

  const CW = 148;
  const CH = 62;
  const GAPX = 54;
  const GAPY = 58;
  const w = Math.min(1, items.perRow) * CW + (items.perRow - 1) * GAPX;
  const h = Math.ceil(items.list.length / items.perRow) * CH + (Math.ceil(items.list.length / items.perRow) - 1) * GAPY;

  if (!items.list.length) return null;

  return (
    <figure className="my-6 overflow-hidden rounded-lg border border-line bg-paper2">
      <figcaption className="flex items-baseline justify-between border-b border-line px-4 py-2.5">
        <span className="smallcaps text-ink3">figure · diagram</span>
        <span className="text-[11.5px] text-ink3">{items.list.length} parts</span>
      </figcaption>
      <div className="overflow-x-auto px-3 py-4">
        <svg viewBox={`0 0 ${Math.max(w, 200)} ${Math.max(h, 60)}`} style={{ minWidth: Math.max(w, 260) }} className="w-full">
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--ink-3)" />
            </marker>
          </defs>
          {items.edges.map((e, i) => {
            const a = pos.get(e.from);
            const b = pos.get(e.to);
            if (!a || !b) return null;
            const x1 = a.x * (CW + GAPX) + CW / 2;
            const y1 = a.y * (CH + GAPY) + CH / 2;
            const x2 = b.x * (CW + GAPX) + CW / 2;
            const y2 = b.y * (CH + GAPY) + CH / 2;
            return (
              <g key={i}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="var(--ink-3)"
                  strokeWidth="1.2"
                  markerEnd="url(#arrow)"
                  strokeDasharray={e.dashed ? "4 3" : undefined}
                  className="draw-line"
                />
                {e.label && (
                  <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 5} textAnchor="middle" className="fill-ink3" style={{ fontSize: 9.5, fontFamily: "var(--font-text)", fontStyle: "italic" }}>
                    {e.label}
                  </text>
                )}
              </g>
            );
          })}
          {items.list.map((n) => {
            const p = pos.get(n.id)!;
            const x = p.x * (CW + GAPX);
            const y = p.y * (CH + GAPY);
            const rx = n.terminal ? CW / 2 : 6;
            return (
              <g key={n.id}>
                <rect
                  x={x}
                  y={y}
                  width={CW}
                  height={CH}
                  rx={rx}
                  fill="var(--paper)"
                  stroke="var(--line-hard)"
                  strokeWidth="1.1"
                />
                <foreignObject x={x + 8} y={y + 6} width={CW - 16} height={CH - 12}>
                  <div
                    style={{
                      fontFamily: "var(--font-text)",
                      fontSize: 11.5,
                      lineHeight: 1.35,
                      color: "var(--ink)",
                      textAlign: "center",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      height: "100%",
                    }}
                  >
                    {n.id}
                  </div>
                </foreignObject>
                {n.note && (
                  <text x={x + CW / 2} y={y + CH + 12} textAnchor="middle" className="fill-accent" style={{ fontSize: 9.5, fontFamily: "var(--font-text)", fontStyle: "italic" }}>
                    {n.note}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {!!caption && <figcaption className="border-t border-line px-4 py-2 text-[12.5px] italic text-ink3">{caption}</figcaption>}
    </figure>
  );
}

function clean(s: string): { id: string; note?: string; terminal?: boolean } {
  let t = s.trim();
  const terminal = /^\(\s*--?/.test(t);
  t = t
    .replace(/^\[|\]$/g, "")
    .replace(/^\(\s*--?|-*\s*\)$/, "")
    .replace(/\)$/g, "")
    .trim();
  const note = /note:\s*(.+)$/i.exec(t)?.[1]?.trim();
  const id = t.replace(/note:\s*.+$/i, "").replace(/[|\s]+$/, "").trim();
  return { id, note, terminal };
}

/* ============================================================
   Shared: the <pre> wrapper used for code blocks
   ============================================================ */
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
