/**
 * Claude-style figure normalization for model-authored SVG.
 *
 * Models draw with whatever palette they feel like — black strokes that
 * vanish on the midnight theme, white plates that glare on atelier,
 * five competing accent colors. This pass restyles any sanitized SVG
 * into the app's drafting language, the way Claude's diagrams look:
 *
 *   - line work in `currentColor` (the theme ink), so it reads on
 *     every theme without the model knowing themes exist
 *   - white/colored background plates removed (transparent canvas)
 *   - saturated hues folded into the three theme accents
 *   - heavy strokes softened toward a uniform ~1.5px hand
 *   - grey fills become faint ink tints instead of mud
 *
 * The one deliberate emphasis is left to the model: wrap the key view
 * in <g class="hl"> and CSS paints it in the accent color.
 * Pure string work (no DOM) so it runs identically in tests and app.
 */

interface Hsl {
  h: number; // 0–360
  s: number; // 0–1
  l: number; // 0–1
  a: number; // 0–1
}

const NAMED: Record<string, string> = {
  black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000",
  blue: "#0000ff", yellow: "#ffff00", orange: "#ffa500", purple: "#800080",
  pink: "#ffc0cb", brown: "#a52a2a", cyan: "#00ffff", aqua: "#00ffff",
  magenta: "#ff00ff", fuchsia: "#ff00ff", teal: "#008080", navy: "#000080",
  maroon: "#800000", olive: "#808000", lime: "#00ff00", silver: "#c0c0c0",
  gray: "#808080", grey: "#808080", darkgray: "#a9a9a9", darkgrey: "#a9a9a9",
  lightgray: "#d3d3d3", lightgrey: "#d3d3d3", dimgray: "#696969", dimgrey: "#696969",
  gold: "#ffd700", coral: "#ff7f50", salmon: "#fa8072", crimson: "#dc143c",
  indigo: "#4b0082", violet: "#ee82ee", skyblue: "#87ceeb", steelblue: "#4682b4",
  royalblue: "#4169e1", seagreen: "#2e8b57", forestgreen: "#228b22",
  darkgreen: "#006400", lightblue: "#add8e6", beige: "#f5f5dc", ivory: "#fffff0",
  tan: "#d2b48c", khaki: "#f0e68c", lavender: "#e6e6fa", tomato: "#ff6347",
  orangered: "#ff4500", darkorange: "#ff8c00", hotpink: "#ff69b4",
};

function hexToHsl(hex: string): Hsl | null {
  let h = hex.replace("#", "");
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.split("").map((c) => c + c).join("") + "ff";
  else if (/^[0-9a-f]{4}$/i.test(h)) h = h.split("").map((c) => c + c).join("");
  else if (/^[0-9a-f]{6}$/i.test(h)) h += "ff";
  if (!/^[0-9a-f]{8}$/i.test(h)) return null;
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const a = parseInt(h.slice(6, 8), 16) / 255;
  return rgbToHsl(r, g, b, a);
}

function rgbToHsl(r: number, g: number, b: number, a = 1): Hsl {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let hDeg = 0;
  let s = 0;
  if (d > 1e-6) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) hDeg = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) hDeg = ((b - r) / d + 2) * 60;
    else hDeg = ((r - g) / d + 4) * 60;
  }
  return { h: hDeg, s, l, a };
}

export function parseSvgColor(raw: string): Hsl | null {
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  if (v.startsWith("#")) return hexToHsl(v);
  const named = NAMED[v];
  if (named) return hexToHsl(named);
  const rgb = /^rgba?\(\s*([\d.]+)(%?)\s*,\s*([\d.]+)(%?)\s*,\s*([\d.]+)(%?)\s*(?:,\s*([\d.]+)(%?)\s*)?\)$/.exec(v);
  if (rgb) {
    const chan = (n: string, pct: string) => {
      const num = parseFloat(n);
      return pct ? Math.min(1, num / 100) : Math.min(1, num / 255);
    };
    const alpha = rgb[7] !== undefined ? Math.min(1, rgb[8] ? parseFloat(rgb[7]) / 100 : parseFloat(rgb[7])) : 1;
    return rgbToHsl(chan(rgb[1], rgb[2]), chan(rgb[3], rgb[4]), chan(rgb[5], rgb[6]), alpha);
  }
  const hsl = /^hsla?\(\s*([\d.]+)(?:deg)?\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*(?:,\s*([\d.]+)(%?)\s*)?\)$/.exec(v);
  if (hsl) {
    const alpha = hsl[4] !== undefined ? Math.min(1, hsl[5] ? parseFloat(hsl[4]) / 100 : parseFloat(hsl[4])) : 1;
    return { h: parseFloat(hsl[1]) % 360, s: Math.min(1, parseFloat(hsl[2]) / 100), l: Math.min(1, parseFloat(hsl[3]) / 100), a: alpha };
  }
  return null;
}

type PaintKind = "stroke" | "fill" | "stop-color";

interface PaintResult {
  /** value for the presentation attribute, or null when it should move to style */
  attr: string | null;
  /** style declaration `prop: value` when a theme token is needed */
  styleDecl: string | null;
  /** multiplies any existing *-opacity */
  opacityScale: number;
}

function accentVar(h: number): string {
  // warm hues keep the Claude-coral role; gold gets brass; cool hues the secondary
  if (h < 42 || h >= 330) return "var(--accent)";
  if (h < 78) return "var(--accent-3)";
  return "var(--accent-2)";
}

function normalizePaint(kind: PaintKind, raw: string): PaintResult | null {
  const v = raw.trim();
  const lower = v.toLowerCase();
  if (!lower || lower === "none" || lower === "transparent" || lower === "inherit" || lower === "currentcolor" || lower.startsWith("url(")) return null;
  const c = parseSvgColor(lower);
  if (!c) return null;

  const prop = kind === "stop-color" ? "stop-color" : kind;
  if (c.s <= 0.14) {
    // Achromatic: fold onto the ink so the drawing adapts to the theme.
    if (kind === "stroke") {
      const scale = c.l <= 0.5 ? 1 : c.l >= 0.85 ? 0.9 : 0.55;
      return { attr: "currentColor", styleDecl: null, opacityScale: c.a * scale };
    }
    const scale = c.l <= 0.28 ? 1 : c.l <= 0.82 ? 0.22 : 0.07;
    return { attr: "currentColor", styleDecl: null, opacityScale: c.a * scale };
  }
  // Saturated: fold into the theme accents rather than keeping rainbow palettes.
  const token = accentVar(c.h);
  if (kind === "fill" && c.l > 0.68) {
    // pale tinted washes (sky-blue planets, cream panels) become faint accent tints
    return { attr: null, styleDecl: `fill:${token}`, opacityScale: c.a * 0.32 };
  }
  return { attr: null, styleDecl: `${prop}:${token}`, opacityScale: c.a };
}

interface Attrs {
  get(name: string): string | null;
}

function readAttrs(tag: string): Attrs {
  const cache = new Map<string, string | null>();
  return {
    get(name) {
      if (!cache.has(name)) {
        const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*"([^"]*)"`, "i").exec(tag) ?? new RegExp(`(?:^|\\s)${name}\\s*=\\s*'([^']*)'`, "i").exec(tag);
        cache.set(name, m ? m[1] : null);
      }
      return cache.get(name)!;
    },
  };
}

function setAttr(tag: string, name: string, value: string | null): string {
  const re = new RegExp(`(\\s)${name}\\s*=\\s*("[^"]*"|'[^']*')`, "i");
  if (value === null) return tag.replace(re, "");
  if (re.test(tag)) return tag.replace(re, `$1${name}="${value}"`);
  // Append before the closing bracket, preserving a self-closing slash.
  return tag.replace(/\s*(\/?>)$/, (end) => ` ${name}="${value}"${end.trim()}`);
}

function numeric(value: string | null): number | null {
  if (value == null) return null;
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : null;
}

function isCanvasPlate(tag: string, viewBox: { w: number; h: number } | null): boolean {
  if (!/^<rect[\s>]/i.test(tag)) return false;
  const attrs = readAttrs(tag);
  const w = attrs.get("width");
  const hgt = attrs.get("height");
  if (w?.trim() === "100%" && hgt?.trim() === "100%") return true;
  const nw = numeric(w);
  const nh = numeric(hgt);
  if (viewBox && nw != null && nh != null) return nw >= viewBox.w * 0.985 && nh >= viewBox.h * 0.985;
  return false;
}

function normalizeStyleDecls(style: string): { style: string; extraOpacity: { stroke?: number; fill?: number } } {
  const extraOpacity: { stroke?: number; fill?: number } = {};
  const kept: string[] = [];
  for (const decl of style.split(";")) {
    const trimmed = decl.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(":");
    if (colon < 0) {
      kept.push(trimmed);
      continue;
    }
    const prop = trimmed.slice(0, colon).trim().toLowerCase();
    const val = trimmed.slice(colon + 1).trim();
    if (prop === "stroke" || prop === "fill" || prop === "stop-color") {
      const paint = normalizePaint(prop, val);
      if (paint) {
        if (paint.styleDecl) kept.push(paint.styleDecl);
        else kept.push(`${prop}:${paint.attr}`);
        if (paint.opacityScale < 0.999) {
          if (prop === "stroke") extraOpacity.stroke = paint.opacityScale;
          if (prop === "fill") extraOpacity.fill = paint.opacityScale;
        }
        continue;
      }
    }
    kept.push(trimmed);
  }
  return { style: kept.join("; "), extraOpacity };
}

function normalizeTag(tag: string, viewBox: { w: number; h: number } | null): string {
  if (tag.startsWith("</")) return tag; // closing tags
  if (!/^<[a-z]/i.test(tag)) return tag;
  let out = tag;
  const plate = isCanvasPlate(out, viewBox);
  // A canvas plate with no explicit fill would still paint default black.
  if (plate && readAttrs(out).get("fill") == null && !/fill\s*:/i.test(readAttrs(out).get("style") ?? "")) {
    out = setAttr(out, "fill", "none");
  }

  const styleDecls: string[] = [];

  const applyOpacity = (which: "stroke" | "fill", scale: number) => {
    if (scale >= 0.999) return;
    const name = which === "stroke" ? "stroke-opacity" : "fill-opacity";
    const existing = numeric(readAttrs(out).get(name));
    const next = Math.max(0.03, (existing ?? 1) * scale);
    out = setAttr(out, name, String(Math.round(next * 100) / 100));
  };

  for (const kind of ["stroke", "fill", "stop-color"] as PaintKind[]) {
    const raw = readAttrs(out).get(kind);
    if (raw == null) continue;
    if (plate && kind === "fill") {
      out = setAttr(out, "fill", "none");
      continue;
    }
    const paint = normalizePaint(kind, raw);
    if (!paint) continue;
    if (paint.styleDecl) {
      styleDecls.push(paint.styleDecl);
      out = setAttr(out, kind, null);
    } else if (paint.attr) {
      out = setAttr(out, kind, paint.attr);
    }
    if (kind !== "stop-color") applyOpacity(kind, paint.opacityScale);
  }

  // Inline style colors (models love style="fill:#...") get the same treatment.
  const styleRaw = readAttrs(out).get("style");
  if (styleRaw) {
    const { style, extraOpacity } = normalizeStyleDecls(styleRaw);
    out = setAttr(out, "style", style || null);
    if (extraOpacity.stroke != null) applyOpacity("stroke", extraOpacity.stroke);
    if (extraOpacity.fill != null) applyOpacity("fill", extraOpacity.fill);
  }
  if (styleDecls.length) {
    const existing = readAttrs(out).get("style");
    out = setAttr(out, "style", [existing, ...styleDecls].filter(Boolean).join("; "));
  }

  // Soften heavy strokes toward the uniform drafting hand.
  const width = numeric(readAttrs(out).get("stroke-width"));
  if (width != null && width > 2) {
    out = setAttr(out, "stroke-width", "1.8");
  }
  return out;
}

/**
 * Restyle a sanitized model SVG into the app's diagram language.
 * Input is expected to have already passed sanitizeSvgFigure.
 */
export function styleFigureSvg(svg: string): string {
  if (!svg) return svg;
  const vb = /viewBox\s*=\s*"([\d.\s-]+)"/i.exec(svg);
  let viewBox: { w: number; h: number } | null = null;
  if (vb) {
    const parts = vb[1].trim().split(/\s+/).map(Number);
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n))) viewBox = { w: parts[2], h: parts[3] };
  }
  return svg.replace(/<[^>]+>/g, (tag) => normalizeTag(tag, viewBox));
}

/** Resolve theme paint tokens to concrete colors for a standalone download. */
export function inlineThemeColors(svg: string, colors: { ink: string; paper: string; accent: string; accent2: string; accent3: string }): string {
  const swap = (input: string, needle: string, value: string) => input.split(needle).join(value);
  let out = swap(svg, "currentColor", colors.ink);
  out = swap(out, "var(--accent-2)", colors.accent2);
  out = swap(out, "var(--accent-3)", colors.accent3);
  out = swap(out, "var(--accent)", colors.accent);
  out = swap(out, "var(--paper)", colors.paper);
  return out;
}
