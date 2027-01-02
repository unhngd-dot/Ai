import DOMPurify from "dompurify";

const FIGURE_FENCES = new Set([
  "plot",
  "graph",
  "figure",
  "diagram",
  "flow",
  "map",
  "mermaid",
  "svg",
  "xml",
  "html",
  "image",
  "illustration",
  // Claude-style declarative diagram specs (rendered natively, never executed)
  "chart",
  "charts",
  "network",
  "sankey",
  "3d",
  "scene",
  "three",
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
      .replace(/\\\(([^\n]*?)\\\)/g, (_m, body: string) => `$${body.trim()}$`)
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
  let fence: { marker: string; lang: string; at: number } | null = null;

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
    fence = { marker: ticks, lang, at: out.length };
    if (!FIGURE_FENCES.has(lang)) {
      out.push(line);
      continue;
    }
    out.push(ticks + lang);
    if (meta) {
      const simpleDiagram = ["diagram", "flow", "map"].includes(lang);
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

  if (streaming && fence && FIGURE_FENCES.has(fence.lang)) {
    out.splice(fence.at, out.length - fence.at, "```figureloading", fence.lang, "```");
  }

  return out.join("\n");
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

/**
 * Sniff a JSON-spec fence by its keys, so a model that writes ```graph with a
 * chart spec (or plain ``` with "type":"bar") still lands on the right
 * renderer instead of a raw code block.
 */
function sniffJsonFigure(raw: string): FigureKind {
  if (!raw.trim().startsWith("{")) return null;
  const head = raw.slice(0, 1200);
  if (/"(?:surface|objects|shapes|curve)"\s*:/.test(head) && /"(?:fn|shape|objects|surface)"\s*:/.test(head)) {
    return "3d";
  }
  if (/"links"\s*:|"edges"\s*:|"nodes"\s*:/.test(head)) {
    // A sankey is a node-link spec whose links carry flow quantities.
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

export function classifyFigureFence(language: string, raw: string): FigureKind {
  const lang = language.toLowerCase();
  if (!FIGURE_FENCES.has(lang)) return null;
  if (/<svg[\s>]/i.test(raw)) return "svg";
  if (
    /^\s*(?:%%[^\n]*\n\s*)*(?:flowchart\b|graph\s+(?:TD|TB|LR|RL|BT)\b|sequenceDiagram\b|classDiagram\b|stateDiagram(?:-v2)?\b|erDiagram\b|mindmap\b|pie\b|gantt\b|gitGraph\b|journey\b|timeline\b)/i.test(
      raw
    )
  ) {
    return "mermaid";
  }
  if (["chart", "charts"].includes(lang)) return "chart";
  if (lang === "network") return "network";
  if (lang === "sankey") return "sankey";
  if (["3d", "scene", "three"].includes(lang)) return "3d";
  if (["diagram", "flow", "map"].includes(lang)) return "diagram";
  if (["image", "illustration"].includes(lang)) return "image";
  if (lang === "svg") return "svg";
  if (lang === "mermaid") return "mermaid";
  // A JSON object inside a generic fence (plot/graph/figure/...) is a spec.
  const sniffed = sniffJsonFigure(raw);
  if (sniffed && lang !== "plot") return sniffed === "network" && languageLooksLikeSankey(raw.slice(0, 1200)) ? "sankey" : sniffed;
  if (["plot", "graph", "figure"].includes(lang)) return sniffed === "chart" ? "chart" : "plot";
  return sniffed;
}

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
  const w = /width\s*=\s*["'](\d+)/i.exec(svg)?.[1] ?? "560";
  const h = /height\s*=\s*["'](\d+)/i.exec(svg)?.[1] ?? "340";
  return svg.replace(/<svg/i, `<svg viewBox="0 0 ${w} ${h}"`);
}

const INK_SKIP_TAGS = new Set(["marker", "defs", "lineargradient", "radialgradient", "stop", "clippath", "mask"]);
const TEXT_TAGS = new Set(["text", "tspan", "textpath", "title", "desc", "foreignobject"]);

const isLiteralColour = (value: string) => {
  const v = value.trim().toLowerCase();
  if (!v) return false;
  if (["none", "transparent", "currentcolor", "inherit", "context-fill", "context-stroke"].includes(v)) return false;
  if (v.startsWith("url(") || v.startsWith("var(")) return false;
  return true;
};

/**
 * A model-drawn SVG is supposed to be ink on a drafting board: line work in the
 * theme's text colour, at most one accent through `<g class="hl">`. Models drift
 * and ship opaque fills (`fill="#808080"` for a galaxy disc), which read as muddy
 * grey slabs in every theme. Instead of rejecting the drawing, wash any literal
 * fill down to a faint currentColor tint and pull literal strokes back to ink,
 * so the figure always obeys the theme. Markers, gradients and text keep their
 * own paint (text just follows the ink colour so it stays legible in dark mode).
 */
export function normalizeSvgInk(svg: string): string {
  // Paint inside these blocks is functional (gradients, masks, arrowheads),
  // so wash the tree in two passes and hand these blocks back untouched.
  const vaults: string[] = [];
  const vaulted = svg.replace(
    /<(marker|defs|clipPath|mask)\b[\s\S]*?<\/\1>/gi,
    (block) => {
      vaults.push(block);
      return `\u0000ink${vaults.length - 1}\u0000`;
    },
  );

  const washed = washedTags(vaulted);
  return washed.replace(/\u0000ink(\d+)\u0000/g, (_m, i: string) => vaults[Number(i)] ?? "");
}

function washedTags(svg: string): string {
  return svg.replace(/<([a-zA-Z][\w:-]*)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))*)\s*(\/?)>/g, (match, rawTag: string, rawAttrs: string, selfClose: string) => {
    const tag = rawTag.toLowerCase();
    if (INK_SKIP_TAGS.has(tag)) return match;

    const isText = TEXT_TAGS.has(tag);
    let attrs = rawAttrs;
    let touched = false;

    attrs = attrs.replace(/(\s)(fill|stroke)\s*=\s*("([^"]*)"|'([^']*)')/gi, (attrMatch, space: string, name: string, _quoted: string, dq?: string, sq?: string) => {
      const value = dq ?? sq ?? "";
      if (!isLiteralColour(value)) return attrMatch;
      touched = true;
      return `${space}${name}="currentColor"`;
    });

    if (isText || !touched) return `<${rawTag}${attrs}${selfClose ? " /" : ""}>`;

    // Fills only get a wash — the geometry is carried by the stroke.
    attrs = attrs.replace(/(\s)fill\s*=\s*"currentColor"/i, ' fill="currentColor"');
    const hasOpacity = /\sfill-opacity\s*=/i.test(attrs);
    const withWash = hasOpacity
      ? attrs
      : attrs.replace(/(\s)fill\s*=\s*"currentColor"/i, '$1fill="currentColor" fill-opacity="0.12"');
    return `<${rawTag}${withWash}${selfClose ? " /" : ""}>`;
  });
}

export function sanitizeModelSvg(raw: string): string {
  if (typeof window === "undefined") return "";
  const match = /<svg[\s\S]*?<\/svg>/i.exec(raw || "");
  if (!match) return "";
  const clean = DOMPurify.sanitize(ensureViewBox(match[0]), {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: [...FORBIDDEN_TAGS, "style", "foreignObject"],
  });
  return normalizeSvgInk(clean.trim());
}
