import { useMemo, useRef, useState } from "react";
import { Network, Waves } from "lucide-react";
import { CHART_PALETTE, formatTick, type NetworkSpec, type SankeySpec } from "@/lib/diagramSpec";
import { FigureCard, serializeSvg, slugifyTitle, downloadTextFile } from "./FigureCard";

const GROUP_COLORS = CHART_PALETTE;
const MUTED = "var(--text-muted)";

/* --------------------------------------------------------------- network */

export function NetworkFigure({ spec, raw }: { spec: NetworkSpec; raw: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<string | null>(null);

  const geom = useMemo(() => {
    const W = 640;
    const H = Math.max(280, Math.min(420, 200 + spec.nodes.length * 16));
    const cx = W / 2;
    const cy = H / 2;
    const radiusX = Math.min(W / 2 - 90, 120 + spec.nodes.length * 9);
    const radiusY = radiusX * 0.62;
    const degree = new Map<string, number>();
    for (const l of spec.links) {
      degree.set(l.source, (degree.get(l.source) ?? 0) + 1);
      degree.set(l.target, (degree.get(l.target) ?? 0) + 1);
    }
    const groups = [...new Set(spec.nodes.map((n) => n.group).filter(Boolean))];
    const pos = new Map<string, { x: number; y: number; r: number; color: string }>();
    spec.nodes.forEach((node, i) => {
      const a = (i / Math.max(1, spec.nodes.length)) * Math.PI * 2 - Math.PI / 2;
      const gi = node.group ? groups.indexOf(node.group) : -1;
      pos.set(node.id, {
        x: cx + radiusX * Math.cos(a),
        y: cy + radiusY * Math.sin(a),
        r: 17 + Math.min(10, (degree.get(node.id) ?? 0) * 2.2),
        color: gi >= 0 ? GROUP_COLORS[gi % GROUP_COLORS.length] : "var(--dora-blue)",
      });
    });
    return { W, H, pos, groups };
  }, [spec]);

  const isLit = (id: string) =>
    active === null || active === id || spec.links.some((l) => (l.source === active && l.target === id) || (l.target === active && l.source === id));

  return (
    <FigureCard
      kind="Network"
      icon={<Network size={15} />}
      title={spec.title}
      copyText={raw}
      onDownload={() => {
        const svg = serializeSvg(svgRef.current);
        if (svg) downloadTextFile(`${slugifyTitle(spec.title, "network")}.svg`, svg);
      }}
    >
      {geom.groups.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
          {geom.groups.map((g, i) => (
            <span key={g} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: GROUP_COLORS[i % GROUP_COLORS.length] }} />
              {g}
            </span>
          ))}
        </div>
      )}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${geom.W} ${geom.H}`}
        className="w-full select-none"
        role="img"
        aria-label={spec.title || "Network graph"}
        onMouseLeave={() => setActive(null)}
      >
        <defs>
          <marker id="dora-net-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 9 5 L 0 9 z" fill="var(--text-muted)" />
          </marker>
        </defs>
        {spec.links.map((l, i) => {
          const a = geom.pos.get(l.source);
          const b = geom.pos.get(l.target);
          if (!a || !b) return null;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const bend = ((i * 37) % 21) - 10; // small deterministic curve
          const mx = (a.x + b.x) / 2 - (dy / dist) * bend;
          const my = (a.y + b.y) / 2 + (dx / dist) * bend;
          const lit = active === null || l.source === active || l.target === active;
          const ux = dx / dist;
          const uy = dy / dist;
          return (
            <g key={i} opacity={lit ? 1 : 0.18}>
              <path
                d={`M ${a.x + ux * a.r} ${a.y + uy * a.r} Q ${mx} ${my} ${b.x - ux * (b.r + 3)} ${b.y - uy * (b.r + 3)}`}
                fill="none"
                stroke={lit && active ? "var(--dora-blue)" : "var(--text-muted)"}
                strokeWidth={lit && active ? 2.2 : 1.5}
                opacity={lit && active ? 0.9 : 0.5}
                markerEnd="url(#dora-net-arrow)"
              />
              {l.label && (
                <text
                  x={mx}
                  y={my - 5}
                  textAnchor="middle"
                  fontSize="10.5"
                  fill={MUTED}
                  style={{ paintOrder: "stroke" }}
                  stroke="var(--bg-elevated)"
                  strokeWidth="3.5"
                >
                  {l.label}
                </text>
              )}
            </g>
          );
        })}
        {spec.nodes.map((node) => {
          const p = geom.pos.get(node.id)!;
          return (
            <g
              key={node.id}
              opacity={isLit(node.id) ? 1 : 0.3}
              onMouseEnter={() => setActive(node.id)}
              style={{ cursor: "default" }}
            >
              <circle cx={p.x} cy={p.y} r={p.r + 6} fill="transparent" />
              <circle cx={p.x} cy={p.y} r={p.r} fill={p.color} fillOpacity="0.16" stroke={p.color} strokeWidth="2" />
              <text
                x={p.x}
                y={p.y + p.r + 15}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="600"
                fill="var(--text-primary)"
                style={{ paintOrder: "stroke" }}
                stroke="var(--bg-elevated)"
                strokeWidth="3.5"
              >
                {node.label.length > 22 ? `${node.label.slice(0, 21)}…` : node.label}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-1 text-center text-[11px]" style={{ color: MUTED }}>
        Hover a node to trace its connections
      </div>
    </FigureCard>
  );
}

/* ---------------------------------------------------------------- sankey */

export function SankeyFigure({ spec, raw }: { spec: SankeySpec; raw: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<string | null>(null);

  const geom = useMemo(() => {
    const W = 680;
    const padX = 118;
    const padTop = 26;
    const padBottom = 26;
    const layerOf = new Map<string, number>();
    for (let iter = 0; iter < spec.nodes.length + 2; iter++) {
      for (const l of spec.links) {
        const next = (layerOf.get(l.source) ?? 0) + 1;
        if (next > (layerOf.get(l.target) ?? 0)) layerOf.set(l.target, next);
      }
    }
    const maxLayer = Math.max(1, ...layerOf.values());
    const layers = new Map<number, string[]>();
    for (const n of spec.nodes) {
      const layer = layerOf.get(n.id) ?? 0;
      if (!layers.has(layer)) layers.set(layer, []);
      layers.get(layer)!.push(n.id);
    }
    const throughput = new Map<string, number>();
    for (const n of spec.nodes) {
      const into = spec.links.filter((l) => l.target === n.id).reduce((a, l) => a + l.value, 0);
      const out = spec.links.filter((l) => l.source === n.id).reduce((a, l) => a + l.value, 0);
      throughput.set(n.id, Math.max(into, out, 0.0001));
    }
    const maxCol = Math.max(...[...layers.values()].map((ids) => ids.reduce((a, id) => a + (throughput.get(id) ?? 0), 0)), 1);
    const colH = 240;
    const nodeW = 16;
    const nodes = new Map<string, { x: number; y: number; h: number; layer: number; color: string }>();
    const colorOf = new Map<string, string>();
    spec.nodes.forEach((n, i) => colorOf.set(n.id, CHART_PALETTE[i % CHART_PALETTE.length]));
    for (const [layer, ids] of layers) {
      const total = ids.reduce((a, id) => a + (throughput.get(id) ?? 0), 0) || 1;
      const gap = ids.length > 1 ? Math.min(18, (colH - ((colH * total) / maxCol) * 0.72) / (ids.length - 1)) : 0;
      let y = padTop + (colH - ((colH * total) / maxCol + gap * (ids.length - 1))) / 2 + ((colH * (1 - total / maxCol)) / 2);
      const x = padX + (layer / maxLayer) * (W - padX * 2);
      for (const id of ids) {
        const h = Math.max(5, (colH * (throughput.get(id) ?? 0)) / maxCol);
        nodes.set(id, { x, y, h, layer, color: colorOf.get(id) ?? CHART_PALETTE[0] });
        y += h + Math.max(6, gap);
      }
    }
    const H = padTop + colH + padBottom;
    // per-node in/out cursors so ribbons stack without overlapping
    const outCursor = new Map<string, number>();
    const inCursor = new Map<string, number>();
    const ribbons = spec.links.map((l) => {
      const s = nodes.get(l.source)!;
      const t = nodes.get(l.target)!;
      const sOff = outCursor.get(l.source) ?? 0;
      const tOff = inCursor.get(l.target) ?? 0;
      const scale = (node: { h: number }, v: number, totalV: number) => (v / Math.max(0.0001, totalV)) * node.h;
      const sTotal = Math.max(0.0001, throughput.get(l.source) ?? l.value);
      const tTotal = Math.max(0.0001, throughput.get(l.target) ?? l.value);
      const sh = Math.min(s.h - sOff, Math.max(2.5, scale(s, l.value, sTotal)));
      const th = Math.min(t.h - tOff, Math.max(2.5, scale(t, l.value, tTotal)));
      outCursor.set(l.source, sOff + sh);
      inCursor.set(l.target, tOff + th);
      const x0 = s.x + nodeW;
      const x1 = t.x;
      const mid = (x0 + x1) / 2;
      return {
        d: `M ${x0} ${s.y + sOff} C ${mid} ${s.y + sOff}, ${mid} ${t.y + tOff}, ${x1} ${t.y + tOff} L ${x1} ${t.y + tOff + th} C ${mid} ${t.y + tOff + th}, ${mid} ${s.y + sOff + sh}, ${x0} ${s.y + sOff + sh} Z`,
        color: s.color,
        link: l,
      };
    });
    return { W, H, nodes, ribbons, nodeW, maxLayer };
  }, [spec]);

  const lit = (id: string) =>
    active === null || active === id || spec.links.some((l) => (l.source === active && l.target === id) || (l.target === active && l.source === id));

  return (
    <FigureCard
      kind="Sankey"
      icon={<Waves size={15} />}
      title={spec.title}
      copyText={raw}
      onDownload={() => {
        const svg = serializeSvg(svgRef.current);
        if (svg) downloadTextFile(`${slugifyTitle(spec.title, "sankey")}.svg`, svg);
      }}
    >
      <div className="overflow-x-auto">
        <svg ref={svgRef} viewBox={`0 0 ${geom.W} ${geom.H}`} className="min-w-[520px] w-full select-none" role="img" aria-label={spec.title || "Sankey diagram"}>
          {geom.ribbons.map((r, i) => {
            const on = active === null || r.link.source === active || r.link.target === active;
            return (
              <path
                key={i}
                d={r.d}
                fill={r.color}
                fillOpacity={on ? (active ? 0.5 : 0.32) : 0.1}
                stroke="none"
                onMouseEnter={() => setActive(r.link.source)}
                onMouseLeave={() => setActive(null)}
              >
                <title>{`${r.link.source} → ${r.link.target}: ${formatTick(r.link.value)}`}</title>
              </path>
            );
          })}
          {spec.nodes.map((n) => {
            const g = geom.nodes.get(n.id)!;
            const labelRight = g.layer < geom.maxLayer && g.x < geom.W / 2;
            return (
              <g key={n.id} opacity={lit(n.id) ? 1 : 0.35} onMouseEnter={() => setActive(n.id)} onMouseLeave={() => setActive(null)}>
                <rect x={g.x} y={g.y} width={geom.nodeW} height={g.h} rx="3" fill={g.color} />
                <text
                  x={labelRight ? g.x + geom.nodeW + 7 : g.x - 7}
                  y={g.y + g.h / 2 + 4}
                  textAnchor={labelRight ? "start" : "end"}
                  fontSize="11.5"
                  fontWeight="600"
                  fill="var(--text-primary)"
                  style={{ paintOrder: "stroke" }}
                  stroke="var(--bg-elevated)"
                  strokeWidth="3.5"
                >
                  {n.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="mt-1 text-center text-[11px]" style={{ color: MUTED }}>
        Ribbon width = amount flowing · hover to trace one path
      </div>
    </FigureCard>
  );
}
