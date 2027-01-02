import React, { useId, useMemo, useRef, useState } from "react";
import { BarChart3 } from "lucide-react";
import { CHART_PALETTE, formatTick, niceTicks, type ChartSpec } from "@/lib/diagramSpec";
import { FigureCard, serializeSvg, slugifyTitle, downloadTextFile } from "./FigureCard";

interface HoverInfo {
  xFrac: number;
  yFrac: number;
  title: string;
  rows: { name: string; color: string; value: string }[];
}

const MUTED = "var(--text-muted)";
const GRID = "var(--border-subtle)";

function Legend({ spec }: { spec: ChartSpec }) {
  if (spec.type === "pie" || spec.type === "donut") return null;
  if (spec.series.length < 2) return null;
  const isLine = spec.type === "line" || spec.type === "area";
  return (
    <div
      className="mb-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] font-medium"
      style={{ color: "var(--text-secondary)" }}
    >
      {spec.series.map((s) => (
        <span key={s.name} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={isLine ? "h-[2.5px] w-3.5 rounded-full" : "h-2.5 w-2.5 rounded-[3px]"}
            style={{ background: s.color }}
          />
          {s.name}
        </span>
      ))}
    </div>
  );
}

function Tooltip({ hover }: { hover: HoverInfo | null }) {
  if (!hover) return null;
  return (
    <div
      className="pointer-events-none absolute z-10 min-w-[120px] rounded-lg border px-2.5 py-1.5 shadow-lg"
      style={{
        left: `min(max(${hover.xFrac * 100}%, 74px), calc(100% - 74px))`,
        top: `${hover.yFrac * 100}%`,
        transform: "translate(-50%, calc(-100% - 10px))",
        background: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
        boxShadow: "var(--shadow-composer)",
      }}
    >
      <div className="mb-0.5 text-[11px] font-bold" style={{ color: "var(--text-primary)" }}>
        {hover.title}
      </div>
      {hover.rows.map((r) => (
        <div key={r.name} className="flex items-center gap-1.5 text-[11px]" style={{ color: "var(--text-secondary)" }}>
          <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />
          <span className="flex-1">{r.name}</span>
          <span className="font-mono font-semibold">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

export function ChartFigure({ spec, raw }: { spec: ChartSpec; raw: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<HoverInfo | null>(null);

  const body = useMemo(() => {
    if (spec.type === "pie" || spec.type === "donut") {
      return <PieChart spec={spec} setHover={setHover} svgRef={svgRef} />;
    }
    if (spec.type === "radar") {
      return <RadarChart spec={spec} setHover={setHover} svgRef={svgRef} />;
    }
    return <CartesianChart spec={spec} setHover={setHover} svgRef={svgRef} />;
  }, [spec]);

  return (
    <FigureCard
      kind="Chart"
      icon={<BarChart3 size={15} />}
      title={spec.title}
      copyText={raw}
      onDownload={() => {
        const svg = serializeSvg(svgRef.current);
        if (svg) downloadTextFile(`${slugifyTitle(spec.title, "chart")}.svg`, svg);
      }}
    >
      <Legend spec={spec} />
      <div className="relative" onMouseLeave={() => setHover(null)}>
        {body}
        <Tooltip hover={hover} />
      </div>
      {(spec.xLabel || spec.yLabel) && (
        <div className="mt-1 text-center text-[11px]" style={{ color: MUTED }}>
          {spec.yLabel && spec.xLabel ? `${spec.yLabel} vs ${spec.xLabel}` : spec.yLabel || spec.xLabel}
        </div>
      )}
    </FigureCard>
  );
}

/* ---------------------------------------------------------- cartesian */

/** Catmull-Rom → cubic Bézier: smooth curves without the overshoot of a plain spline. */
function smoothPath(points: readonly (readonly [number, number])[], tension = 0.32): string {
  if (points.length === 0) return "";
  if (points.length < 3) {
    return points.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  }
  let d = `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const c1x = p1[0] + (p2[0] - p0[0]) * tension;
    const c1y = p1[1] + (p2[1] - p0[1]) * tension;
    const c2x = p2[0] - (p3[0] - p1[0]) * tension;
    const c2y = p2[1] - (p3[1] - p1[1]) * tension;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

function CartesianChart({
  spec,
  setHover,
  svgRef,
}: {
  spec: ChartSpec;
  setHover: (h: HoverInfo | null) => void;
  svgRef: React.RefObject<SVGSVGElement | null>;
}) {
  const { type } = spec;
  const [cursor, setCursor] = useState<number | null>(null);
  const gradientSeed = useId().replace(/:/g, "");
  const W = 640;
  const H = 330;
  const padL = 54;
  const padR = 18;
  const padT = 16;
  const padB = spec.xLabel ? 52 : 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const geom = useMemo(() => {
    if (type === "scatter") {
      const xs = spec.series.flatMap((s) => (s.points ?? []).map((p) => p[0]));
      const ys = spec.series.flatMap((s) => (s.points ?? []).map((p) => p[1]));
      const xt = niceTicks(Math.min(...xs, 0), Math.max(...xs, 1), 5);
      const yt = niceTicks(Math.min(...ys, 0), Math.max(...ys, 1), 5);
      return { xt, yt, xMin: xt.min, xMax: xt.max, yMin: yt.min, yMax: yt.max };
    }
    let min = 0;
    let max = 0;
    if (spec.stacked && type === "bar") {
      const n = spec.labels.length;
      for (let i = 0; i < n; i++) {
        let pos = 0;
        let neg = 0;
        for (const s of spec.series) {
          const v = s.data[i] ?? 0;
          if (v >= 0) pos += v;
          else neg += v;
        }
        min = Math.min(min, neg);
        max = Math.max(max, pos);
      }
    } else {
      for (const s of spec.series) {
        for (const v of s.data) {
          min = Math.min(min, v);
          max = Math.max(max, v);
        }
      }
    }
    if (type === "bar" && min > 0) min = 0;
    const yt = niceTicks(min, max, 5);
    return { xt: null, yt, xMin: 0, xMax: Math.max(1, spec.labels.length - 1), yMin: yt.min, yMax: yt.max };
  }, [spec, type]);

  const sx = (i: number) => padL + ((i + 0.5) / spec.labels.length) * plotW;
  const sxScatter = (x: number) => padL + ((x - geom.xMin) / Math.max(1e-9, geom.xMax - geom.xMin)) * plotW;
  const sy = (v: number) => padT + (1 - (v - geom.yMin) / Math.max(1e-9, geom.yMax - geom.yMin)) * plotH;
  const catSlot = plotW / Math.max(1, spec.labels.length);
  const labelStep = Math.max(1, Math.ceil(spec.labels.length / 10));

  const fmt = (v: number) => `${formatTick(v)}${spec.unit ? ` ${spec.unit}` : ""}`;

  const hoverAt = (xPx: number, yPx: number, title: string, rows: HoverInfo["rows"]) =>
    setHover({ xFrac: xPx / W, yFrac: yPx / H, title, rows });

  const isCartesianSeries = type === "line" || type === "area";

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${W} ${H}`}
      className="w-full select-none"
      role="img"
      aria-label={spec.title || "Chart"}
      onMouseMove={
        isCartesianSeries
          ? (e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = ((e.clientX - rect.left) / rect.width) * W;
              const idx = Math.round(((relX - padL) / plotW) * spec.labels.length - 0.5);
              const clamped = Math.max(0, Math.min(spec.labels.length - 1, idx));
              setCursor(clamped);
              const first = spec.series[0]?.data[clamped];
              const anchorY = Number.isFinite(first) ? sy(first as number) : padT + plotH / 2;
              hoverAt(sx(clamped), anchorY, String(spec.labels[clamped] ?? clamped + 1), [
                ...spec.series.map((sr) => ({
                  name: sr.name,
                  color: sr.color,
                  value: fmt(sr.data[clamped] ?? 0),
                })),
              ]);
            }
          : undefined
      }
      onMouseLeave={() => {
        setCursor(null);
        setHover(null);
      }}
    >
      {/* y gridlines + ticks */}
      {geom.yt.ticks.map((t, i) => (
        <g key={t}>
          <line
            x1={padL}
            x2={W - padR}
            y1={sy(t)}
            y2={sy(t)}
            stroke={GRID}
            strokeWidth="1"
            strokeDasharray={i === 0 ? undefined : "3 6"}
            opacity={i === 0 ? 1 : 0.9}
          />
          <text
            x={padL - 10}
            y={sy(t) + 3.5}
            textAnchor="end"
            fontSize="10.5"
            fill={MUTED}
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {formatTick(t)}
          </text>
        </g>
      ))}
      {/* x baseline */}
      <line
        x1={padL}
        x2={W - padR}
        y1={padT + plotH}
        y2={padT + plotH}
        stroke="var(--border-strong)"
        strokeWidth="1"
        opacity="0.7"
      />
      {type === "scatter" &&
        geom.xt?.ticks.map((t) => (
          <text key={`x${t}`} x={sxScatter(t)} y={H - padB + 18} textAnchor="middle" fontSize="10.5" fill={MUTED}>
            {formatTick(t)}
          </text>
        ))}
      {/* zero line */}
      {geom.yMin < 0 && geom.yMax > 0 && (
        <line
          x1={padL}
          x2={W - padR}
          y1={sy(0)}
          y2={sy(0)}
          stroke="var(--border-strong)"
          strokeWidth="1.2"
          strokeDasharray="4 4"
        />
      )}

      {/* crosshair: one guide, every series read at the same x */}
      {isCartesianSeries && cursor !== null && (
        <g pointerEvents="none">
          <line
            x1={sx(cursor)}
            x2={sx(cursor)}
            y1={padT}
            y2={padT + plotH}
            stroke="var(--text-muted)"
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity="0.55"
          />
          {spec.series.map((sr) => {
            const v = sr.data[cursor];
            if (!Number.isFinite(v) || v < geom.yMin || v > geom.yMax) return null;
            return (
              <circle
                key={`x-${sr.name}`}
                cx={sx(cursor)}
                cy={sy(v)}
                r="3.6"
                fill={sr.color}
                stroke="var(--bg-elevated)"
                strokeWidth="1.6"
              />
            );
          })}
        </g>
      )}

      {type === "bar" && (
        <g>
          {spec.labels.map((label, i) => {
            const groupW = Math.min(catSlot * 0.68, spec.stacked ? catSlot * 0.55 : (catSlot * 0.68) / spec.series.length);
            const groupX = sx(i) - (spec.stacked ? groupW / 2 : (groupW * spec.series.length) / 2);
            let stackPos = 0;
            let stackNeg = 0;
            return (
              <g key={label + i}>
                {spec.series.map((s, si) => {
                  const v = s.data[i] ?? 0;
                  let y0: number;
                  let y1: number;
                  let x: number;
                  if (spec.stacked) {
                    if (v >= 0) {
                      y0 = sy(stackPos + v);
                      y1 = sy(stackPos);
                      stackPos += v;
                    } else {
                      y0 = sy(stackNeg);
                      y1 = sy(stackNeg + v);
                      stackNeg += v;
                    }
                    x = groupX;
                  } else {
                    y0 = sy(Math.max(v, 0));
                    y1 = sy(Math.min(v, 0));
                    if (v >= 0) y0 = sy(v);
                    x = groupX + si * groupW;
                    y1 = sy(0);
                    if (v < 0) {
                      y0 = sy(0);
                      y1 = sy(v);
                    }
                  }
                  const h = Math.max(1.5, Math.abs(y1 - y0));
                  return (
                    <g key={s.name}>
                      <rect
                        x={x + (spec.stacked ? 0 : 1.5)}
                        y={Math.min(y0, y1)}
                        width={Math.max(2, groupW - (spec.stacked ? 0 : 3))}
                        height={h}
                        rx={Math.min(3, h / 2)}
                        fill={s.color}
                        onMouseEnter={() =>
                          hoverAt(x + groupW / 2, Math.min(y0, y1), label, [{ name: s.name, color: s.color, value: fmt(v) }])
                        }
                      />
                      {!spec.stacked && spec.series.length === 1 && spec.labels.length <= 8 && (
                        <text
                          x={x + groupW / 2}
                          y={Math.min(y0, y1) - 5}
                          textAnchor="middle"
                          fontSize="10.5"
                          fontWeight="600"
                          fill={MUTED}
                        >
                          {formatTick(v)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>
      )}

      {(type === "line" || type === "area") && (
        <g>
          {spec.series.map((s, si) => {
            const pts = s.data.map((v, i) => [sx(i), sy(v)] as const);
            const line = smoothPath(pts);
            const areaPath =
              pts.length > 1
                ? `${line} L ${pts[pts.length - 1][0].toFixed(1)} ${sy(Math.max(0, geom.yMin)).toFixed(1)} L ${pts[0][0].toFixed(1)} ${sy(Math.max(0, geom.yMin)).toFixed(1)} Z`
                : "";
            const gradientId = `area-${gradientSeed}-${si}`;
            return (
              <g key={s.name}>
                {type === "area" && (
                  <>
                    <defs>
                      <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={s.color} stopOpacity="0.30" />
                        <stop offset="100%" stopColor={s.color} stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    <path d={areaPath} fill={`url(#${gradientId})`} stroke="none" />
                  </>
                )}
                <path
                  d={line}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {pts.map(([x, y], i) =>
                  pts.length <= 14 ? (
                    <circle
                      key={i}
                      cx={x}
                      cy={y}
                      r="3.2"
                      fill={s.color}
                      stroke="var(--bg-elevated)"
                      strokeWidth="1.4"
                      onMouseEnter={() =>
                        hoverAt(x, y, String(spec.labels[i] ?? i + 1), [
                          ...spec.series.map((sr) => ({
                            name: sr.name,
                            color: sr.color,
                            value: fmt(sr.data[i] ?? 0),
                          })),
                        ])
                      }
                    />
                  ) : null,
                )}
                {/* fat invisible hit areas for dense lines */}
                {pts.length > 14 &&
                  pts.map(([x, y], i) => (
                    <circle
                      key={`h${i}`}
                      cx={x}
                      cy={y}
                      r="7"
                      fill="transparent"
                      onMouseEnter={() =>
                        hoverAt(x, y, String(spec.labels[i] ?? i + 1), [
                          ...spec.series.map((sr) => ({
                            name: sr.name,
                            color: sr.color,
                            value: fmt(sr.data[i] ?? 0),
                          })),
                        ])
                      }
                    />
                  ))}
                {si === -1 ? null : null}
              </g>
            );
          })}
        </g>
      )}

      {type === "scatter" && (
        <g>
          {spec.series.map((s) =>
            (s.points ?? []).map(([px, py], i) => (
              <circle
                key={s.name + i}
                cx={sxScatter(px)}
                cy={sy(py)}
                r="5"
                fill={s.color}
                opacity="0.78"
                stroke="var(--bg-elevated)"
                strokeWidth="1.4"
                onMouseEnter={() =>
                  hoverAt(sxScatter(px), sy(py), s.name, [
                    { name: "x", color: s.color, value: fmt(px) },
                    { name: "y", color: s.color, value: fmt(py) },
                  ])
                }
              />
            )),
          )}
        </g>
      )}

      {/* x category labels */}
      {type !== "scatter" &&
        spec.labels.map((label, i) =>
          i % labelStep === 0 ? (
            <text key={label + i} x={sx(i)} y={H - padB + 18} textAnchor="middle" fontSize="10.5" fill={MUTED}>
              {label.length > 12 ? `${label.slice(0, 11)}…` : label}
            </text>
          ) : null,
        )}
      {spec.xLabel && (
        <text x={padL + plotW / 2} y={H - 6} textAnchor="middle" fontSize="11" fontWeight="600" fill={MUTED}>
          {spec.xLabel}
        </text>
      )}
      {spec.yLabel && (
        <text
          x={-(padT + plotH / 2)}
          y={14}
          textAnchor="middle"
          fontSize="11"
          fontWeight="600"
          fill={MUTED}
          transform="rotate(-90)"
        >
          {spec.yLabel}
        </text>
      )}
    </svg>
  );
}

/* ------------------------------------------------------------------- pie */

function pieSlicePath(cx: number, cy: number, rOuter: number, rInner: number, a0: number, a1: number): string {
  const p = (r: number, a: number) => [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
  const [x0, y0] = p(rOuter, a0);
  const [x1, y1] = p(rOuter, a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  if (rInner <= 0) return `M ${cx} ${cy} L ${x0} ${y0} A ${rOuter} ${rOuter} 0 ${large} 1 ${x1} ${y1} Z`;
  const [ix1, iy1] = p(rInner, a1);
  const [ix0, iy0] = p(rInner, a0);
  return `M ${x0} ${y0} A ${rOuter} ${rOuter} 0 ${large} 1 ${x1} ${y1} L ${ix1} ${iy1} A ${rInner} ${rInner} 0 ${large} 0 ${ix0} ${iy0} Z`;
}

function PieChart({
  spec,
  setHover,
  svgRef,
}: {
  spec: ChartSpec;
  setHover: (h: HoverInfo | null) => void;
  svgRef: React.RefObject<SVGSVGElement | null>;
}) {
  const [active, setActive] = useState<number | null>(null);
  const s = spec.series[0];
  const data = s?.data ?? [];
  const total = data.reduce((acc, v) => acc + Math.max(0, v), 0) || 1;
  const W = 640;
  const H = 300;
  const cx = 185;
  const cy = H / 2;
  const rOuter = 118;
  const rInner = spec.type === "donut" ? 66 : 0;

  let angle = -Math.PI / 2;
  const slices = data.map((v, i) => {
    const frac = Math.max(0, v) / total;
    const a0 = angle;
    const a1 = angle + frac * Math.PI * 2;
    angle = a1;
    return { i, v, frac, a0, a1, label: spec.labels[i] ?? `Item ${i + 1}`, color: CHART_PALETTE[i % CHART_PALETTE.length] };
  });

  return (
    <div className="flex flex-col items-center gap-2 sm:flex-row sm:gap-4">
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[430px] shrink-0 select-none" role="img" aria-label={spec.title || "Pie chart"}>
        {slices.map((sl) => {
          const grow = active === sl.i ? 7 : 0;
          return (
            <path
              key={sl.i}
              d={pieSlicePath(cx, cy, rOuter + grow, rInner ? Math.max(0, rInner - grow * 0.4) : 0, sl.a0 + 0.004, sl.a1 - 0.004)}
              fill={sl.color}
              fillOpacity={active === null || active === sl.i ? 0.95 : 0.55}
              stroke="var(--bg-elevated)"
              strokeWidth="2"
              onMouseEnter={() => {
                setActive(sl.i);
                const mid = (sl.a0 + sl.a1) / 2;
                setHover({
                  xFrac: Math.min(0.62, (cx + (rOuter + 12) * Math.cos(mid)) / W + 0.18),
                  yFrac: (cy + (rOuter + 12) * Math.sin(mid)) / H,
                  title: sl.label,
                  rows: [
                    {
                      name: s.name,
                      color: sl.color,
                      value: `${formatTick(sl.v)}${spec.unit ? ` ${spec.unit}` : ""} · ${(sl.frac * 100).toFixed(1)}%`,
                    },
                  ],
                });
              }}
              onMouseLeave={() => {
                setActive(null);
                setHover(null);
              }}
            />
          );
        })}
        {spec.type === "donut" && (
          <text x={cx} y={cy + 4} textAnchor="middle" fontSize="13" fontWeight="700" fill={MUTED}>
            {slices.length} parts
          </text>
        )}
      </svg>
      <div className="min-w-[170px] flex-1 space-y-1.5">
        {slices.map((sl) => (
          <button
            key={sl.i}
            type="button"
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-[12.5px] transition-colors hover:bg-[var(--bg-hover)]"
            onMouseEnter={() => setActive(sl.i)}
            onMouseLeave={() => setActive(null)}
            style={{ color: "var(--text-secondary)", opacity: active === null || active === sl.i ? 1 : 0.55 }}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-[4px]" style={{ background: sl.color }} />
            <span className="min-w-0 flex-1 truncate">{sl.label}</span>
            <span className="font-mono font-semibold" style={{ color: "var(--text-primary)" }}>
              {formatTick(sl.v)}
            </span>
            <span className="w-11 text-right font-mono" style={{ color: MUTED }}>
              {(sl.frac * 100).toFixed(1)}%
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- radar */

function RadarChart({
  spec,
  setHover,
  svgRef,
}: {
  spec: ChartSpec;
  setHover: (h: HoverInfo | null) => void;
  svgRef: React.RefObject<SVGSVGElement | null>;
}) {
  const W = 640;
  const H = 340;
  const cx = W / 2;
  const cy = H / 2 + 4;
  const R = 112;
  const n = Math.max(3, spec.labels.length);
  const maxV = Math.max(1, ...spec.series.flatMap((s) => s.data));
  const rings = [0.25, 0.5, 0.75, 1];
  const pt = (i: number, frac: number) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return [cx + R * frac * Math.cos(a), cy + R * frac * Math.sin(a)] as const;
  };

  return (
    <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full max-w-[520px] select-none" role="img" aria-label={spec.title || "Radar chart"}>
      {rings.map((r) => (
        <polygon
          key={r}
          points={spec.labels.map((_, i) => pt(i, r).join(",")).join(" ")}
          fill="none"
          stroke={GRID}
          strokeWidth="1"
        />
      ))}
      {spec.labels.map((label, i) => {
        const [x, y] = pt(i, 1);
        const [lx, ly] = pt(i, 1.22);
        return (
          <g key={label + i}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke={GRID} strokeWidth="1" />
            <text
              x={lx}
              y={ly + 4}
              textAnchor={Math.abs(lx - cx) < 12 ? "middle" : lx > cx ? "start" : "end"}
              fontSize="11.5"
              fontWeight="600"
              fill={MUTED}
            >
              {label}
            </text>
          </g>
        );
      })}
      {spec.series.map((s) => {
        const pts = spec.labels.map((_, i) => pt(i, Math.max(0, s.data[i] ?? 0) / maxV));
        return (
          <g key={s.name}>
            <polygon
              points={pts.map((p) => p.join(",")).join(" ")}
              fill={s.color}
              fillOpacity="0.22"
              stroke={s.color}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {pts.map(([x, y], i) => (
              <circle
                key={i}
                cx={x}
                cy={y}
                r="6"
                fill="transparent"
                onMouseEnter={() =>
                  setHover({
                    xFrac: x / W,
                    yFrac: y / H,
                    title: String(spec.labels[i] ?? i + 1),
                    rows: spec.series.map((sr) => ({
                      name: sr.name,
                      color: sr.color,
                      value: `${formatTick(sr.data[i] ?? 0)}${spec.unit ? ` ${spec.unit}` : ""}`,
                    })),
                  })
                }
              />
            ))}
          </g>
        );
      })}
    </svg>
  );
}
