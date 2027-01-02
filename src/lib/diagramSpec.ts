/**
 * Declarative diagram specs — the Claude-Artifacts equivalent for Doraemon.
 *
 * The model never emits executable JavaScript. It emits a small JSON spec in a
 * fenced block (```chart / ```network / ```sankey / ```3d) and the app renders
 * it natively (SVG React charts, SVG node-link graphs, Three.js scenes).
 * This is deliberate: it works offline, inside the Android WebView, in every
 * theme, and a malformed spec degrades to a copyable code block instead of
 * breaking the lesson. Parsers here are tolerant on purpose — models often
 * add trailing commas, use single quotes, or switch key aliases.
 */

/* ------------------------------------------------------------------ utils */

export function parseLooseJson(raw: string): unknown | null {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  const slice = text.slice(start, end + 1);
  const attempts = [
    slice,
    slice.replace(/,\s*([}\]])/g, "$1"), // trailing commas
    slice.replace(/,\s*([}\]])/g, "$1").replace(/'/g, '"'), // single quotes
  ];
  for (const attempt of attempts) {
    try {
      return JSON.parse(attempt);
    } catch {
      /* try next */
    }
  }
  return null;
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function asString(v: unknown, fallback = ""): string {
  return typeof v === "string" && v.trim() ? v.trim() : fallback;
}

function asNumber(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? parseFloat(v) : NaN;
  return Number.isFinite(n) ? n : NaN;
}

function asNumberArray(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  return v.map(asNumber).filter((n) => Number.isFinite(n));
}

/**
 * One curated categorical ramp, ordered for maximum separation between
 * neighbouring series. All eight sit in a narrow lightness band, so a chart
 * reads as a set rather than a bag of colours — and every one stays legible on
 * both the light and the dark canvas.
 */
export const CHART_PALETTE = [
  "#2b7fff", // cobalt
  "#12b0a0", // teal
  "#e4a11b", // amber
  "#d9557a", // rose
  "#7a6bf0", // violet
  "#3fa45f", // green
  "#c96a3c", // clay
  "#64748b", // slate
];

/** Sequential tint of one hue — used for flows, heat and emphasis. */
export const CHART_SEQUENTIAL = [
  "#cfe2ff",
  "#9fc4ff",
  "#6ea6ff",
  "#3d88ff",
  "#2b7fff",
  "#1f5fd0",
];

/* ------------------------------------------------------------------ chart */

export type ChartType = "bar" | "line" | "area" | "pie" | "donut" | "scatter" | "radar";

export interface ChartSeries {
  name: string;
  /** data points; for scatter these are [x, y] pairs */
  data: number[];
  points?: [number, number][];
  color: string;
}

export interface ChartSpec {
  title: string;
  type: ChartType;
  labels: string[];
  series: ChartSeries[];
  xLabel: string;
  yLabel: string;
  unit: string;
  stacked: boolean;
}

const CHART_TYPES = new Set<string>(["bar", "line", "area", "pie", "donut", "scatter", "radar", "column", "histogram"]);

export function parseChartSpec(raw: string): ChartSpec | null {
  const obj = asRecord(parseLooseJson(raw)) ?? parseShorthandChart(raw);
  if (!obj) return null;

  let type = asString(obj.type, "bar").toLowerCase();
  if (type === "column") type = "bar";
  if (type === "histogram") type = "bar";
  if (!CHART_TYPES.has(type)) type = "bar";

  const labelsRaw = Array.isArray(obj.labels) ? obj.labels : Array.isArray(obj.categories) ? obj.categories : [];
  const labels = labelsRaw.map((l, i) => (typeof l === "string" || typeof l === "number" ? String(l) : `Item ${i + 1}`));

  const seriesRaw: unknown[] = Array.isArray(obj.series)
    ? obj.series
    : Array.isArray(obj.datasets)
      ? obj.datasets
      : Array.isArray(obj.data) && obj.data.length && typeof obj.data[0] === "object" && obj.data[0] !== null
        ? (obj.data as unknown[])
        : [];

  const series: ChartSeries[] = seriesRaw
    .map((entry, i) => {
      const rec = asRecord(entry);
      if (!rec) return null;
      const name = asString(rec.name, asString(rec.label, `Series ${i + 1}`));
      const color = asString(rec.color, CHART_PALETTE[i % CHART_PALETTE.length]);
      if (type === "scatter") {
        const pts: [number, number][] = [];
        const arr = Array.isArray(rec.data) ? rec.data : Array.isArray(rec.points) ? rec.points : [];
        for (const p of arr) {
          if (Array.isArray(p) && p.length >= 2) {
            const x = asNumber(p[0]);
            const y = asNumber(p[1]);
            if (Number.isFinite(x) && Number.isFinite(y)) pts.push([x, y]);
          } else {
            const pr = asRecord(p);
            if (pr) {
              const x = asNumber(pr.x);
              const y = asNumber(pr.y);
              if (Number.isFinite(x) && Number.isFinite(y)) pts.push([x, y]);
            }
          }
        }
        return pts.length ? { name, data: pts.map((p) => p[1]), points: pts, color } : null;
      }
      const data = asNumberArray(rec.data ?? rec.values ?? rec.numbers);
      return data.length ? { name, data, color } : null;
    })
    .filter((s): s is ChartSeries => s !== null);

  // Single-series shorthand: {"labels":[...],"data":[1,2,3]}
  if (!series.length && Array.isArray(obj.data)) {
    const data = asNumberArray(obj.data);
    if (data.length) {
      series.push({ name: asString(obj.name, "Value"), data, color: CHART_PALETTE[0] });
    }
  }

  if (!series.length) return null;

  const allLabels =
    labels.length >= Math.max(...series.map((s) => (s.points ? s.points.length : s.data.length)))
      ? labels
      : series[0].points
        ? series[0].points.map((_, i) => String(i + 1))
        : Array.from({ length: series[0].data.length }, (_, i) => String(i + 1));

  return {
    title: asString(obj.title, ""),
    type: type as ChartType,
    labels: allLabels,
    series,
    xLabel: asString(obj.xLabel, asString(obj.xAxis, "")),
    yLabel: asString(obj.yLabel, asString(obj.yAxis, "")),
    unit: asString(obj.unit, ""),
    stacked: obj.stacked === true,
  };
}

/** Tolerant fallback: `type: bar` / `labels: a, b` / `name: 1, 2, 3` lines. */
function parseShorthandChart(raw: string): Record<string, unknown> | null {
  if (raw.trim().startsWith("{")) return null;
  const obj: Record<string, unknown> = {};
  const series: Record<string, unknown>[] = [];
  for (const line of raw.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    const m = /^([A-Za-z][\w ]*?)\s*:\s*(.+)$/.exec(t);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "labels" || key === "categories") obj.labels = val.split(",").map((s) => s.trim());
    else if (key === "type" || key === "title" || key === "xLabel" || key === "yLabel" || key === "unit") obj[key] = val;
    else series.push({ name: m[1], data: val.split(",").map((s) => parseFloat(s)) });
  }
  if (!series.length) return null;
  obj.series = series;
  if (!obj.type) obj.type = "bar";
  return obj;
}

/* ------------------------------------------------------------------ ticks */

export function niceTicks(min: number, max: number, count = 5): { ticks: number[]; min: number; max: number } {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    min = 0;
    max = 1;
  }
  const span = max - min;
  const step0 = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const norm = step0 / mag;
  const niceNorm = norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10;
  const step = niceNorm * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(10)));
  return { ticks, min: lo, max: hi };
}

export function formatTick(v: number): string {
  if (Number.isInteger(v)) return String(v);
  return String(Number(v.toFixed(2)));
}

/* ----------------------------------------------------------------- network */

export interface NetworkNode {
  id: string;
  label: string;
  group: string;
}

export interface NetworkLink {
  source: string;
  target: string;
  label: string;
  value: number;
}

export interface NetworkSpec {
  title: string;
  nodes: NetworkNode[];
  links: NetworkLink[];
}

export function parseNetworkSpec(raw: string): NetworkSpec | null {
  const obj = asRecord(parseLooseJson(raw));
  if (obj) {
    const nodesRaw: unknown[] = Array.isArray(obj.nodes) ? obj.nodes : [];
    const linksRaw: unknown[] = Array.isArray(obj.links)
      ? obj.links
      : Array.isArray(obj.edges)
        ? obj.edges
        : Array.isArray(obj.connections)
          ? obj.connections
          : [];
    const nodes: NetworkNode[] = [];
    const seen = new Set<string>();
    const addNode = (n: NetworkNode) => {
      if (n.id && !seen.has(n.id)) {
        seen.add(n.id);
        nodes.push(n);
      }
    };
    for (const entry of nodesRaw) {
      if (typeof entry === "string") addNode({ id: entry, label: entry, group: "" });
      else {
        const rec = asRecord(entry);
        if (!rec) continue;
        const id = asString(rec.id, asString(rec.label, asString(rec.name, "")));
        if (!id) continue;
        addNode({ id, label: asString(rec.label, asString(rec.name, id)), group: asString(rec.group, asString(rec.category, "")) });
      }
    }
    const links: NetworkLink[] = [];
    for (const entry of linksRaw) {
      const rec = asRecord(entry);
      if (!rec) continue;
      const source = asString(rec.source, asString(rec.from, ""));
      const target = asString(rec.target, asString(rec.to, ""));
      if (!source || !target) continue;
      addNode({ id: source, label: source, group: "" });
      addNode({ id: target, label: target, group: "" });
      const value = asNumber(rec.value ?? rec.weight);
      links.push({ source, target, label: asString(rec.label, ""), value: Number.isFinite(value) ? value : 1 });
    }
    if (nodes.length >= 2 && links.length >= 1) {
      return { title: asString(obj.title, ""), nodes, links };
    }
    return nodes.length >= 2 ? { title: asString(obj.title, ""), nodes, links } : null;
  }

  // Line shorthand: `A -> B : label` / `A => B`
  const nodesMap = new Map<string, NetworkNode>();
  const links: NetworkLink[] = [];
  const titleMatch = /^title\s*:\s*(.+)$/im.exec(raw);
  for (const line of raw.split("\n")) {
    const t = line.trim();
    const m = /^(.+?)\s*(?:->|=>|—>|→)\s*(.+)$/.exec(t);
    if (!m) continue;
    const clean = (s: string) => s.replace(/[\[\](){}"]/g, "").trim();
    const labelParts = m[2].split(/\s*:\s*/);
    const source = clean(m[1]);
    const target = clean(labelParts[0]);
    if (!source || !target) continue;
    for (const id of [source, target]) {
      if (!nodesMap.has(id)) nodesMap.set(id, { id, label: id, group: "" });
    }
    links.push({ source, target, label: (labelParts[1] ?? "").trim(), value: 1 });
  }
  if (nodesMap.size >= 2 && links.length) {
    return { title: titleMatch?.[1]?.trim() ?? "", nodes: [...nodesMap.values()], links };
  }
  return null;
}

/* ------------------------------------------------------------------- sankey */

export interface SankeySpec {
  title: string;
  nodes: { id: string; label: string }[];
  links: NetworkLink[];
}

/** Sankey reuses the network parser — every link just needs a positive value. */
export function parseSankeySpec(raw: string): SankeySpec | null {
  const net = parseNetworkSpec(raw);
  if (!net || !net.links.some((l) => l.value > 0)) return null;
  return {
    title: net.title,
    nodes: net.nodes.map((n) => ({ id: n.id, label: n.label })),
    links: net.links.filter((l) => l.value > 0),
  };
}

/* ---------------------------------------------------------------------- 3d */

export interface SceneObject {
  shape: string;
  label: string;
  color: string;
  position: [number, number, number];
  scale: [number, number, number];
  rotation: [number, number, number];
}

export interface Scene3dSpec {
  title: string;
  objects: SceneObject[];
  surface: { fn: string; color: string; wireframe: boolean; xRange: [number, number]; yRange: [number, number] } | null;
  curve: { x: string; y: string; z: string; color: string; range: [number, number] } | null;
  camera: [number, number, number] | null;
  autoRotate: boolean;
}

function asVec3(v: unknown, fallback: [number, number, number]): [number, number, number] {
  if (Array.isArray(v) && v.length >= 3) {
    const nums = v.slice(0, 3).map(asNumber);
    if (nums.every((n) => Number.isFinite(n))) return nums as [number, number, number];
  }
  if (typeof v === "number" && Number.isFinite(v)) return [v, v, v];
  return fallback;
}

function asRange(v: unknown, fallback: [number, number]): [number, number] {
  if (Array.isArray(v) && v.length >= 2) {
    const a = asNumber(v[0]);
    const b = asNumber(v[1]);
    if (Number.isFinite(a) && Number.isFinite(b) && b > a) return [a, b];
  }
  return fallback;
}

const SHAPE_ALIASES: Record<string, string> = {
  cube: "box",
  ball: "sphere",
  pyramid: "cone",
  grid: "plane",
};

export function parseScene3dSpec(raw: string): Scene3dSpec | null {
  const obj = asRecord(parseLooseJson(raw));
  if (!obj) return null;

  const objects: SceneObject[] = [];
  const objectsRaw = Array.isArray(obj.objects) ? obj.objects : Array.isArray(obj.shapes) ? obj.shapes : [];
  for (const entry of objectsRaw.slice(0, 24)) {
    const rec = asRecord(entry);
    if (!rec) continue;
    let shape = asString(rec.shape, asString(rec.type, "")).toLowerCase();
    shape = SHAPE_ALIASES[shape] ?? shape;
    if (!["box", "sphere", "cone", "cylinder", "torus", "plane", "axes"].includes(shape)) shape = "box";
    objects.push({
      shape,
      label: asString(rec.label, asString(rec.name, "")),
      color: asString(rec.color, "#009fe8"),
      position: asVec3(rec.position ?? rec.pos, [0, 0, 0]),
      scale: asVec3(rec.scale ?? rec.size, [1, 1, 1]),
      rotation: asVec3(rec.rotation, [0, 0, 0]),
    });
  }

  let surface: Scene3dSpec["surface"] = null;
  const surfRec = asRecord(obj.surface);
  if (surfRec && typeof surfRec.fn === "string" && surfRec.fn.trim()) {
    surface = {
      fn: surfRec.fn.trim(),
      color: asString(surfRec.color, "#009fe8"),
      wireframe: surfRec.wireframe === true,
      xRange: asRange(surfRec.xRange ?? surfRec.x, [-3, 3]),
      yRange: asRange(surfRec.yRange ?? surfRec.y, [-3, 3]),
    };
  }

  let curve: Scene3dSpec["curve"] = null;
  const curveRec = asRecord(obj.curve) ?? asRecord(obj.path);
  if (curveRec && typeof curveRec.x === "string") {
    curve = {
      x: curveRec.x,
      y: typeof curveRec.y === "string" ? curveRec.y : "sin(t)",
      z: typeof curveRec.z === "string" ? curveRec.z : "0",
      color: asString(curveRec.color, "#e60012"),
      range: asRange(curveRec.range ?? curveRec.t, [0, 6.28]),
    };
  }

  if (!objects.length && !surface && !curve) return null;

  return {
    title: asString(obj.title, ""),
    objects,
    surface,
    curve,
    camera: Array.isArray(obj.camera) ? asVec3(obj.camera, [4, 3, 6]) : null,
    autoRotate: obj.autoRotate !== false,
  };
}
