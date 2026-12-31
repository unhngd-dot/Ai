import { normalizeMathMarkdown } from "./lessonMath";

const FIGURE_FENCES = new Set(["plot", "graph", "figure", "diagram", "flow", "map", "mermaid", "svg", "xml", "html", "image", "illustration"]);

/** Preserve visual syntax on the fence's first line and wait only while streaming.
 * CommonMark treats a final unclosed fence as closed at EOF; so do we. */
export function normalizeLessonMarkdown(source: string, streaming = false): string {
  const out: string[] = [];
  let fence: { marker: string; lang: string; at: number } | null = null;
  for (const line of normalizeMathMarkdown(source).split("\n")) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (marker && marker[1][0] === fence.marker[0] && marker[1].length >= fence.marker.length && !marker[2].trim()) fence = null;
      out.push(line);
      continue;
    }
    if (!marker) { out.push(line); continue; }
    const [, ticks, info] = marker;
    const [language = "", ...rest] = info.trim().split(/\s+/);
    const lang = language.toLowerCase();
    const meta = rest.join(" ");
    fence = { marker: ticks, lang, at: out.length };
    if (!FIGURE_FENCES.has(lang)) { out.push(line); continue; }
    out.push(ticks + lang);
    if (meta) {
      const simpleDiagram = ["diagram", "flow", "map"].includes(lang);
      const looksLikeCode = /^(?:flowchart|graph|sequenceDiagram|stateDiagram|classDiagram|erDiagram|mindmap|<svg|\[)/i.test(meta);
      out.push(simpleDiagram && !looksLikeCode && !/^(?:label|title|caption)\s*:/i.test(meta) ? `label: ${meta}` : meta);
    }
  }
  if (streaming && fence && FIGURE_FENCES.has(fence.lang)) {
    out.splice(fence.at, out.length - fence.at, "```figureloading", fence.lang, "```");
  }
  return out.join("\n");
}

export type FigureKind = "plot" | "diagram" | "mermaid" | "svg" | "image" | null;
/** Content wins over ambiguous model aliases such as `figure` and `graph`. */
export function figureKind(language: string, source: string): FigureKind {
  if (!FIGURE_FENCES.has(language)) return null;
  if (/<svg[\s>]/i.test(source)) return "svg";
  if (/^\s*(?:%%[^\n]*\n\s*)*(?:flowchart\b|graph\s+(?:TD|TB|LR|RL|BT)\b|sequenceDiagram\b|classDiagram\b|stateDiagram(?:-v2)?\b|erDiagram\b|mindmap\b|pie\b|gantt\b|gitGraph\b|journey\b|timeline\b|block-beta\b|xychart-beta\b)/.test(source)) return "mermaid";
  if (["diagram", "flow", "map"].includes(language)) return "diagram";
  if (["plot", "graph", "figure"].includes(language)) return "plot";
  if (["image", "illustration"].includes(language)) return "image";
  if (language === "svg") return "svg";
  if (language === "mermaid") return "mermaid";
  return null;
}
