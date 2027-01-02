import DOMPurify from "dompurify";

/* ============================================================================
   FENCE VOCABULARY
   The model does not always use the fence we taught it: it writes ```drawing,
   ```atom, ```html, ```graph — or ```diagram with a mermaid body. Routing by the
   language alone is therefore the main source of "I asked for an atom and got a
   bar chart". Every fence is classified from its CONTENT first, and only then
   from its label.
   ========================================================================== */

/** Fences whose body is a drawing (SVG markup). */
const SVG_FENCES = new Set([
  "svg",
  "xml",
  "html",
  "drawing",
  "draw",
  "schematic",
  "sketch",
  "vector",
  "illustration-svg",
]);

/** Fences whose body is a declarative JSON spec. */
const JSON_FENCES = new Set(["chart", "charts", "network", "sankey", "3d", "scene", "three"]);

/** Fences whose body is a layered text flow (the app lays these out itself). */
const DIAGRAM_FENCES = new Set(["diagram", "flow", "flows", "map", "flowchart", "steps", "pipeline", "process"]);

/** Fences whose body is a mermaid program. */
const MERMAID_FENCES = new Set(["mermaid", "mmd", "flow-diagram"]);

/** Fences whose body is an algebraic plot with sliders. */
const PLOT_FENCES = new Set(["plot", "graph", "figure", "function", "functions"]);

/** Fences that can never hold a photograph — the app renders a caption only. */
const IMAGE_FENCES = new Set(["image", "illustration", "photo", "picture"]);

/** Every fence the renderer knows how to hold open while it streams. */
const FIGURE_FENCES = new Set([
  ...SVG_FENCES,
  ...JSON_FENCES,
  ...DIAGRAM_FENCES,
  ...MERMAID_FENCES,
  ...PLOT_FENCES,
  ...IMAGE_FENCES,
  // legacy names kept so older conversations still render
  "plot",
  "chart",
  "3d",
  "svg",
  "mermaid",
  "diagram",
  "image",
  "sankey",
  "network",
]);

/** Normalize \[...\], \(...\), and single-line $$...$$ without altering fenced or inline code. */
export function normalizeMathMarkdown(source: string): string {
  const lines = source.split("\n");
  let fence: { char: string; size: number } | null = null;
  let prose: string[] = [];
  const result: string[] = [];

  const flush = () => {
    if (!prose.length) return;
    const codeSpans: string[] = [];
    let text = prose
      .join("\n")
      .replace(/(`+)([\s\S]*?)\1/g, (val) => `\u0000CODE${codeSpans.push(val) - 1}\u0000`);

    text = text
      .replace(/\\\[([\s\S]*?)\\\]/g, (_m, body: string) => `\n\n$$\n${body.trim()}\n$$\n\n`)
      .replace(/\\\(([^\\n]*?)\\\)/g, (_m, body: string) => `$${body.trim()}$`)
      .replace(/\$\$([\s\S]*?)\$\$/g, (_m, body: string) => `\n\n$$\n${body.trim()}\n$$\n\n`)
      .replace(/\u0000CODE(\d+)\u0000/g, (_m, idx: string) => codeSpans[Number(idx)]);

    result.push(text);
    prose = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!fence && /^ {0,3}>/.test(line)) {
      flush();
      const quote: string[] = [];
      while (i < lines.length && /^ {0,3}>/.test(lines[i])) {
        quote.push(lines[i++].replace(/^ {0,3}> ?/, ""));
      }
      i--;
      result.push(
        normalizeMathMarkdown(quote.join("\n"))
          .split("\n")
          .map((v) => `> ${v}`)
          .join("\n")
      );
      continue;
    }

    const marker = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (!fence && marker) {
      flush();
      fence = { char: marker[1][0], size: marker[1].length };
      result.push(line);
    } else if (fence) {
      result.push(line);
      if (marker && marker[1][0] === fence.char && marker[1].length >= fence.size && !marker[2].trim()) {
        fence = null;
      }
    } else {
      prose.push(line);
    }
  }
  flush();
  return result.join("\n");
}

/** Normalize figure fences and hold incomplete streaming figures until closed. */
export function normalizeLessonMarkdown(source: string, streaming = false): string {
  const out: string[] = [];
  let fence: { marker: string; lang: string; at: number; body: string[] } | null = null;

  for (const line of normalizeMathMarkdown(source).split("\n")) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (
        marker &&
        marker[1][0] === fence.marker[0] &&
        marker[1].length >= fence.marker.length &&
        !marker[2].trim()
      ) {
        fence = null;
      } else {
        fence.body.push(line);
      }
      out.push(line);
      continue;
    }
    if (!marker) {
      out.push(line);
      continue;
    }
    const [, ticks, info] = marker;
    const [language = "", ...rest] = info.trim().split(/\s+/);
    const lang = language.toLowerCase();
    const meta = rest.join(" ");
    fence = { marker: ticks, lang, at: out.length, body: [] };
    if (!FIGURE_FENCES.has(lang)) {
      out.push(line);
      continue;
    }
    out.push(ticks + lang);
    if (meta) {
      const simpleDiagram = DIAGRAM_FENCES.has(lang);
      const looksLikeCode = /^(?:flowchart|graph|sequenceDiagram|stateDiagram|classDiagram|erDiagram|mindmap|<svg|\[)/i.test(
        meta
      );
      out.push(
        simpleDiagram && !looksLikeCode && !/^(?:label|title|caption)\s*:/i.test(meta)
          ? `label: ${meta}`
          : meta
      );
    }
  }

  // Hold an unclosed figure open while it streams so the reader never sees a
  // half-drawn spec. Novel fences (```drawing, ```atom) are held too, but only
  // when what has arrived so far is actually figure-shaped.
  if (streaming && fence) {
    const held = FIGURE_FENCES.has(fence.lang) || looksLikeFigureBody(fence.lang, fence.body.join("\n"));
    if (held) {
      out.splice(fence.at, out.length - fence.at, "```figureloading", fence.lang || "figure", "```");
    }
  }

  return out.join("\n");
}

function looksLikeFigureBody(lang: string, body: string): boolean {
  if (SVG_FENCES.has(lang) || MERMAID_FENCES.has(lang) || DIAGRAM_FENCES.has(lang)) return true;
  const head = body.trim();
  if (!head) return false;
  if (/<svg[\s>]/i.test(head)) return true;
  if (looksLikeMermaid(head)) return true;
  if (head.startsWith("{") && sniffJsonFigure(head) !== null) return true;
  return false;
}

export type FigureKind =
  | "plot"
  | "diagram"
  | "mermaid"
  | "svg"
  | "image"
  | "chart"
  | "network"
  | "sankey"
  | "3d"
  | null;

/* ------------------------------------------------------------- classifiers */

const MERMAID_SIGNATURE =
  /^(?:flowchart\b|graph\s+(?:TD|TB|LR|RL|BT|td|tb|lr|rl|bt)\b|sequenceDiagram\b|classDiagram\b|stateDiagram(?:-v2)?\b|erDiagram\b|mindmap\b|pie\b|gantt\b|gitGraph\b|journey\b|timeline\b|quadrantChart\b|requirementDiagram\b|C4Context\b|block-beta\b|zenuml\b)/;

/** Strip leading `%%` directives/comments, then match the diagram keyword. */
function looksLikeMermaid(raw: string): boolean {
  let s = raw.trimStart();
  while (s.startsWith("%%")) {
    const nl = s.indexOf("\n");
    if (nl < 0) return false;
    s = s.slice(nl + 1).trimStart();
  }
  return MERMAID_SIGNATURE.test(s);
}

/** `f(x) = …`, `y = …`, or the slider line format `a = 1 | 0 | 4 | 0.1`. */
function looksLikePlot(raw: string): boolean {
  if (/\b[a-zA-Z]\w*\s*\(\s*[a-zA-Z]\s*(?:,\s*[a-zA-Z]\s*)*\)\s*=[^=]/.test(raw)) return true;
  return /^\s*[a-zA-Z]\w*\s*=\s*-?[\d.]+\s*\|/m.test(raw);
}

/** `[A] -> [B]`, `A => B`, the layered flow dialect the app lays out itself. */
function looksLikeFlow(raw: string): boolean {
  if (!/(?:->|=>|—>|→)/.test(raw)) return false;
  return /^\s*[\[(][^\]\n]+[\])]\s*(?:->|=>|—>|→)/m.test(raw) || /^\s*[^\n\[\]{}]{1,40}\s*->\s*[^\n\[\]{}]{1,40}/m.test(raw);
}

/**
 * Sniff a JSON-spec fence by its keys, so a model that writes ```graph with a
 * chart spec (or plain ``` with "type":"bar") still lands on the right
 * renderer instead of a raw code block.
 */
function sniffJsonFigure(raw: string): FigureKind {
  const text = raw.trim();
  if (!text.startsWith("{")) return null;
  const head = text.slice(0, 1200);
  if (/"(?:surface|objects|shapes|curve)"\s*:/.test(head) && /"(?:fn|shape|objects|surface)"\s*:/.test(head)) {
    return "3d";
  }
  if (/"links"\s*:|"edges"\s*:|"nodes"\s*:/.test(head)) {
    if (languageLooksLikeSankey(head)) return "sankey";
    return "network";
  }
  if (/"type"\s*:\s*"(?:bar|line|area|pie|donut|scatter|radar|column)"/i.test(head) || /"(?:series|datasets|labels)"\s*:/.test(head)) {
    return "chart";
  }
  return null;
}

function languageLooksLikeSankey(head: string): boolean {
  return /"value"\s*:/.test(head) && /"links"\s*:/.test(head);
}

/**
 * Decide which renderer owns a fence.
 *
 * Order matters and is the fix for misrouted figures:
 *   1. a body that is unmistakably SVG or mermaid wins over a wrong label —
 *      ```atom and ```html holding a drawing must reach the drawing plate;
 *   2. then the explicit fence label (authoritative for JSON specs);
 *   3. then content sniffing for generic/unknown fences;
 *   4. otherwise null → an honest copyable code block, never a wrong picture.
 */
export function classifyFigureFence(language: string, raw: string): FigureKind {
  const lang = (language || "").toLowerCase().trim();
  const body = (raw || "").trim();
  if (!body) return null;

  // 1. The body decides first when it is unmistakable. A model that labels its
  //    drawing ```atom, ```html or ```figure must still reach the drawing plate.
  //    Outside a figure fence the bar is higher — a plain block that merely
  //    *mentions* <svg (a lesson teaching markup, say) must stay source code.
  const knownFigure = FIGURE_FENCES.has(lang);
  if (body.startsWith("{")) {
    if (!knownFigure) return null;
    const sniffed = sniffJsonFigure(body);
    if (sniffed) return sniffed;
  } else if (knownFigure) {
    if (/<svg[\s>]/i.test(body)) return "svg";
    if (looksLikeMermaid(body)) return "mermaid";
  } else if (/^<svg[\s>]/i.test(body)) {
    return "svg";
  } else if (looksLikeMermaid(body)) {
    return "mermaid";
  }

  // 2. Then the explicit fence label — authoritative for the JSON specs and for
  //    the fences with a fixed body shape.
  if (SVG_FENCES.has(lang)) return "svg";
  if (MERMAID_FENCES.has(lang)) return "mermaid";
  if (lang === "chart" || lang === "charts") return "chart";
  if (lang === "network") return "network";
  if (lang === "sankey") return "sankey";
  if (JSON_FENCES.has(lang)) return "3d";
  if (DIAGRAM_FENCES.has(lang)) return "diagram";
  if (IMAGE_FENCES.has(lang)) return "image";
  if (lang === "plot") return "plot";

  // 3. Fences that mean "some kind of figure" but carry a body we have to read
  //    (```graph with a plot, ```figure with a flow). Sniffing here only — never
  //    for arbitrary languages, or `def f(x) -> int:` would become a flowchart.
  if (PLOT_FENCES.has(lang)) {
    // parsePlotSpec also understands {"fn":"x^2"} — anything that was a chart,
    // network or scene was already claimed in step 1.
    if (body.startsWith("{")) return "plot";
    if (looksLikeFlow(body)) return "diagram";
    return looksLikePlot(body) ? "plot" : null;
  }

  // 4. Nothing recognisable: an honest copyable code block, never a wrong
  //    picture. (Novel fences are still held open while they stream.)
  return null;
}

/* ------------------------------------------------------------ svg sanitize */

const FORBIDDEN_TAGS = [
  "script",
  "iframe",
  "object",
  "embed",
  "link",
  "meta",
  "base",
  "form",
  "input",
  "button",
  "title",
];

function ensureViewBox(svg: string): string {
  if (/viewBox\s*=/i.test(svg)) return svg;
  const w = /width\s*=\s*["']([\d.]+)/i.exec(svg)?.[1] ?? "560";
  const h = /height\s*=\s*["']([\d.]+)/i.exec(svg)?.[1] ?? "340";
  return svg.replace(/<svg/i, `<svg viewBox="0 0 ${w} ${h}"`);
}

const INK_SKIP_TAGS = new Set(["marker", "defs", "lineargradient", "radialgradient", "stop", "clippath", "mask"]);
const TEXT_TAGS = new Set(["text", "tspan", "textpath", "title", "desc", "foreignobject"]);
/** Real geometry — a bare `<g>` wrapper is not a drawing. */
const DRAWABLE_TAGS = new Set(["circle", "ellipse", "rect", "line", "path", "polygon", "polyline", "text", "use", "image"]);

const isLiteralColour = (value: string) => {
  const v = value.trim().toLowerCase();
  if (!v) return false;
  if (["none", "transparent", "currentcolor", "inherit", "context-fill", "context-stroke"].includes(v)) return false;
  if (v.startsWith("url(") || v.startsWith("var(")) return false;
  return true;
};

/* ------------------------------------------------------- theme-safe paints */

type Hsl = { h: number; s: number; l: number };

const NAMED_COLOURS: Record<string, string> = {
  black: "#000000",
  white: "#ffffff",
  red: "#e60012",
  blue: "#2b7fff",
  green: "#3fa45f",
  yellow: "#f5b800",
  gold: "#e4a11b",
  orange: "#e07a1f",
  purple: "#7a6bf0",
  violet: "#7a6bf0",
  pink: "#d9557a",
  magenta: "#c0286f",
  cyan: "#12b0a0",
  teal: "#12b0a0",
  lime: "#6bbf3a",
  brown: "#8a5a2b",
  gray: "#808080",
  grey: "#808080",
  silver: "#9aa3ad",
  navy: "#1f3a6e",
  olive: "#7a7d1f",
  maroon: "#8a2233",
  indigo: "#4b4fd6",
};

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r: number, g: number, b: number): Hsl {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rr) h = ((gg - bb) / d + (gg < bb ? 6 : 0)) / 6;
  else if (max === gg) h = ((bb - rr) / d + 2) / 6;
  else h = ((rr - gg) / d + 4) / 6;
  return { h: h * 360, s, l };
}

function hslToHex({ h, s, l }: Hsl): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const [r, g, b] =
    hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x];
  const m = l - c / 2;
  const to = (v: number) =>
    Math.max(0, Math.min(255, Math.round((v + m) * 255)))
      .toString(16)
      .padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

/**
 * A model's colour has to survive both themes. Keep the hue (it carries meaning
 * — red for oxygen, blue for hydrogen, amber for the nucleus) but pull saturation
 * and lightness into a band that stays legible on white and on near-black, so a
 * figure never ships a black slab in dark mode or a washed-out line in light mode.
 */
export function themeSafePaint(value: string): string | null {
  const raw = value.trim();
  const lower = raw.toLowerCase();
  const hexSource = NAMED_COLOURS[lower] ?? (/^#[0-9a-f]{3,8}$/i.test(raw) ? raw : null);
  const rgb = hexSource ? hexToRgb(hexSource) : parseRgbFunction(raw);
  if (!rgb) return null;
  const hsl = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  if (hsl.s < 0.12) return null; // neutral → the theme's ink handles it
  const safe: Hsl = {
    h: hsl.h,
    s: Math.min(0.85, Math.max(0.5, hsl.s)),
    l: Math.min(0.6, Math.max(0.44, hsl.l)),
  };
  return hslToHex(safe);
}

function parseRgbFunction(raw: string): [number, number, number] | null {
  const m = /^rgba?\(([^)]+)\)$/i.exec(raw);
  if (!m) return null;
  const parts = m[1].split(/[,/\s]+/).filter(Boolean).map((p) => parseFloat(p));
  if (parts.length < 3 || parts.some((p) => !Number.isFinite(p))) return null;
  return [parts[0], parts[1], parts[2]];
}

/** Area of a shape in viewBox units — used to tell a mark from a slab. */
function shapeArea(tag: string, attrs: string): number | null {
  const num = (name: string) => {
    const m = new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`).exec(attrs);
    if (!m) return NaN;
    const v = parseFloat(m[1]);
    return Number.isFinite(v) ? v : NaN;
  };
  if (tag === "circle") {
    const r = num("r");
    return Number.isFinite(r) ? Math.PI * r * r : null;
  }
  if (tag === "ellipse") {
    const rx = num("rx");
    const ry = num("ry");
    return Number.isFinite(rx) && Number.isFinite(ry) ? Math.PI * rx * ry : null;
  }
  if (tag === "rect") {
    const w = num("width");
    const h = num("height");
    return Number.isFinite(w) && Number.isFinite(h) ? w * h : null;
  }
  return null;
}

function viewBoxArea(svg: string): number {
  const m = /viewBox\s*=\s*["']([^"']+)["']/i.exec(svg);
  if (m) {
    const nums = m[1].trim().split(/[\s,]+/).map(parseFloat);
    if (nums.length === 4 && nums.every((n) => Number.isFinite(n)) && nums[2] > 0 && nums[3] > 0) {
      return nums[2] * nums[3];
    }
  }
  const w = parseFloat(/width\s*=\s*["']([\d.]+)/i.exec(svg)?.[1] ?? "");
  const h = parseFloat(/height\s*=\s*["']([\d.]+)/i.exec(svg)?.[1] ?? "");
  if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) return w * h;
  return 560 * 340;
}

/**
 * A model-drawn SVG is supposed to be ink on a drafting board, but a drawing is
 * not only line work: an atom's nucleus, a cell's cytoplasm, a shaded region all
 * carry meaning through fill. Earlier versions flattened every literal fill to a
 * 12% ghost, which made small marks (electrons, particles, force arrows) vanish
 * entirely — "the atom with invisible electrons".
 *
 * The rules now:
 *   - line work and text always become the theme's ink (legible both modes);
 *   - a NEUTRAL fill (grey/black) is a slab → wash it to a faint ink tint when
 *     it covers a real area, but keep it solid when it is a small mark;
 *   - a CHROMATIC fill keeps its hue, re-mapped into a band that works on both
 *     themes, so colour still carries meaning;
 *   - an explicit fill-opacity from the model is always respected.
 * Markers, gradients and text keep their own paint (text follows the ink colour).
 */
export function normalizeSvgInk(svg: string): string {
  const vaults: string[] = [];
  const vaulted = svg.replace(
    /<(marker|defs|clipPath|mask)\b[\s\S]*?<\/\1>/gi,
    (block) => {
      vaults.push(block);
      return `\u0000ink${vaults.length - 1}\u0000`;
    },
  );

  const area = viewBoxArea(vaulted);
  const markArea = area * 0.04;
  const washed = washedTags(vaulted, markArea);
  return washed.replace(/\u0000ink(\d+)\u0000/g, (_m, i: string) => vaults[Number(i)] ?? "");
}

function washedTags(svg: string, markArea: number): string {
  return svg.replace(
    /<([a-zA-Z][\w:-]*)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))*)\s*(\/?)>/g,
    (match, rawTag: string, rawAttrs: string, selfClose: string) => {
      const tag = rawTag.toLowerCase();
      if (INK_SKIP_TAGS.has(tag)) return match;

      const isText = TEXT_TAGS.has(tag);
      const painted = { kind: null as null | "neutral" | "chromatic" };
      let attrs = rawAttrs;
      let touched = false;

      attrs = attrs.replace(
        /(\s)(fill|stroke)\s*=\s*("([^"]*)"|'([^']*)')/gi,
        (attrMatch, space: string, name: string, _quoted: string, dq?: string, sq?: string) => {
          const value = dq ?? sq ?? "";
          if (!isLiteralColour(value)) return attrMatch;
          touched = true;
          // Line work and labels are always the theme's ink.
          if (name.toLowerCase() === "stroke" || isText) {
            return `${space}${name}="currentColor"`;
          }
          const safe = themeSafePaint(value);
          if (safe) {
            painted.kind = "chromatic";
            return `${space}fill="${safe}"`;
          }
          painted.kind = "neutral";
          return `${space}fill="currentColor"`;
        },
      );

      if (!touched) return `<${rawTag}${attrs}${selfClose ? " /" : ""}>`;
      // Text keeps a flat ink fill — washing a label just makes it unreadable.
      if (isText) return `<${rawTag}${attrs}${selfClose ? " /" : ""}>`;
      // No literal fill of its own (line work, or a gradient the model owns).
      if (!painted.kind) return `<${rawTag}${attrs}${selfClose ? " /" : ""}>`;
      // An explicit opacity from the model is part of the drawing: keep it.
      if (/\sfill-opacity\s*=/i.test(attrs)) return `<${rawTag}${attrs}${selfClose ? " /" : ""}>`;

      const area = tag === "g" ? null : shapeArea(tag, attrs);
      const isMark = area !== null && area <= markArea;
      // Small marks (electrons, particles, nodes) stay solid so they do not
      // disappear; real areas get a tint so labels and lines stay readable.
      if (isMark) return `<${rawTag}${attrs}${selfClose ? " /" : ""}>`;
      return `<${rawTag}${attrs} fill-opacity="${painted.kind === "chromatic" ? "0.5" : "0.12"}"${selfClose ? " /" : ""}>`;
    },
  );
}

/* ---------------------------------------------------------- svg validation */

export interface SvgFigureReport {
  /** False when the drawing cannot be rendered at all (no root, no geometry). */
  ok: boolean;
  /** What was wrong and what the renderer did about it. */
  issues: string[];
  /** The markup to render (viewBox / xmlns repaired). */
  svg: string;
  /** The plate caption: `<desc>` if present, else the first label. */
  caption: string;
  /** Number of text labels — a technical figure with none is suspicious. */
  labels: number;
}

const CAPTION_STOP = new Set(["diagram", "figure", "image", "drawing", "schematic", "untitled"]);

function textOf(fragment: string): string {
  return fragment
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Repair and grade a model-drawn SVG before it reaches the plate.
 * Everything that can be fixed is fixed (viewBox, xmlns, a truncated tail);
 * only a drawing with no geometry at all is rejected, because a blank plate is
 * worse than a copyable source block.
 */
export function validateSvgFigure(raw: string): SvgFigureReport {
  const issues: string[] = [];
  const match = /<svg[\s\S]*?(<\/svg>|$)/i.exec(raw || "");
  if (!match || !/<svg[\s>]/i.test(match[0])) {
    return { ok: false, issues: ["no-svg-root"], svg: "", caption: "", labels: 0 };
  }

  let svg = match[0];
  if (!/<\/svg\s*>\s*$/i.test(svg)) {
    // The model stopped mid-tag. Finish the open element rather than lopping
    // off the only shape in the drawing, then close the root.
    const tail = svg.slice(svg.lastIndexOf(">") + 1).trim();
    if (tail.startsWith("<")) svg = `${svg.trimEnd()}>`;
    svg = `${svg.trimEnd()}\n</svg>`;
    issues.push("closed-truncated-markup");
  }
  if (!/viewBox\s*=/i.test(svg)) {
    svg = ensureViewBox(svg);
    issues.push("added-viewBox");
  }
  if (!/xmlns\s*=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    issues.push("added-xmlns");
  }

  const drawable = Array.from(svg.matchAll(/<([a-zA-Z][\w:-]*)\b/g)).filter((m) => DRAWABLE_TAGS.has(m[1].toLowerCase()));
  if (!drawable.length) {
    return { ok: false, issues: [...issues, "no-drawable-geometry"], svg: "", caption: "", labels: 0 };
  }

  const labelText = Array.from(svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi)).map((m) => textOf(m[1])).filter(Boolean);
  const desc = /<desc[^>]*>([\s\S]*?)<\/desc>/i.exec(svg)?.[1] ?? "";
  const captionSource = textOf(desc) || labelText[0] || "";
  const caption = captionSource.length > 88 ? `${captionSource.slice(0, 85).trim()}…` : captionSource;
  if (!caption || CAPTION_STOP.has(caption.toLowerCase())) issues.push("missing-caption");
  if (!labelText.length) issues.push("no-labels");

  return { ok: true, issues, svg, caption, labels: labelText.length };
}

export interface PreparedSvg {
  /** Themed, sanitized markup ready for the plate. */
  svg: string;
  /** Plate caption (`<desc>` or the first label). */
  caption: string;
  /** Repairs applied and anything still worth knowing. */
  issues: string[];
  /** Count of text labels in the drawing. */
  labels: number;
}

/**
 * Validate + sanitize + theme in one pass. Returns null when the drawing cannot
 * be rendered, so the caller can fall back to a copyable source block instead of
 * an empty plate.
 */
export function prepareModelSvg(raw: string): PreparedSvg | null {
  if (typeof window === "undefined") return null;
  const report = validateSvgFigure(raw);
  if (!report.ok) return null;
  const clean = DOMPurify.sanitize(ensureViewBox(report.svg), {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: [...FORBIDDEN_TAGS, "style", "foreignObject"],
  });
  const svg = normalizeSvgInk(clean.trim());
  if (!svg) return null;
  return { svg, caption: report.caption, issues: report.issues, labels: report.labels };
}

export function sanitizeModelSvg(raw: string): string {
  return prepareModelSvg(raw)?.svg ?? "";
}
