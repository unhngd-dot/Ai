// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  classifyFigureFence,
  normalizeLessonMarkdown,
  normalizeSvgInk,
  prepareModelSvg,
  themeSafePaint,
  validateSvgFigure,
} from "./lessonFormat";

const ATOM_SVG = `<svg viewBox="0 0 560 340" xmlns="http://www.w3.org/2000/svg">
  <desc>Bohr model of a lithium atom</desc>
  <g class="hl"><circle cx="280" cy="170" r="32" fill="#f5b800" stroke="#000" stroke-width="2"/></g>
  <ellipse cx="280" cy="170" rx="200" ry="76" fill="none" stroke="#333" stroke-width="1.4"/>
  <circle cx="458" cy="114" r="7" fill="#2b7fff"/>
  <circle cx="102" cy="226" r="7" fill="#2b7fff"/>
  <text x="280" y="175" text-anchor="middle" font-size="12" fill="#000">nucleus</text>
  <text x="352" y="92" font-size="13" fill="#000">electron</text>
</svg>`;

describe("fence routing", () => {
  it("sends a drawing to the drawing plate whatever fence it arrived in", () => {
    // The bug this guards: a model that labels its atom ```atom, ```html or
    // ```figure used to fall through to a raw code block.
    expect(classifyFigureFence("atom", ATOM_SVG)).toBe("svg");
    expect(classifyFigureFence("html", ATOM_SVG)).toBe("svg");
    expect(classifyFigureFence("xml", ATOM_SVG)).toBe("svg");
    expect(classifyFigureFence("", ATOM_SVG)).toBe("svg");
    expect(classifyFigureFence("schematic", ATOM_SVG)).toBe("svg");
  });

  it("reads the body before the label when the label is wrong", () => {
    expect(classifyFigureFence("diagram", "flowchart LR\n  A --> B")).toBe("mermaid");
    expect(classifyFigureFence("svg", '{"type":"bar","labels":["a"],"series":[{"name":"s","data":[1]}]}')).toBe("chart");
    expect(classifyFigureFence("mermaid", ATOM_SVG)).toBe("svg");
    expect(classifyFigureFence("graph", "[Read] -> [Try] -> [Prove]")).toBe("diagram");
  });

  it("still routes every documented spec fence", () => {
    expect(classifyFigureFence("chart", '{"type":"bar","series":[]}')).toBe("chart");
    expect(classifyFigureFence("network", "{}")).toBe("network");
    expect(classifyFigureFence("sankey", "{}")).toBe("sankey");
    expect(classifyFigureFence("3d", "{}")).toBe("3d");
    expect(classifyFigureFence("plot", "f(x) = x^2")).toBe("plot");
    expect(classifyFigureFence("diagram", "[A] -> [B]")).toBe("diagram");
    expect(classifyFigureFence("mermaid", "sequenceDiagram\n A->>B: hi")).toBe("mermaid");
    expect(classifyFigureFence("image", "a photo of a cell")).toBe("image");
  });

  it("never mistakes source code for a diagram", () => {
    expect(classifyFigureFence("python", "def f(x) -> int:\n    return x")).toBeNull();
    expect(classifyFigureFence("typescript", "const g = (n: number) => n;")).toBeNull();
    expect(classifyFigureFence("rust", "fn main() -> Result<(), Error> {}")).toBeNull();
    expect(classifyFigureFence("bash", "ls -la | grep foo")).toBeNull();
    expect(classifyFigureFence("prose", "Just some words about atoms.")).toBeNull();
    // A lesson that quotes markup is not a drawing.
    expect(classifyFigureFence("", "const tag = '<svg viewBox=\"0 0 10 10\">';")).toBeNull();
    expect(classifyFigureFence("", '{"type":"bar","labels":["a"],"series":[{"name":"s","data":[1]}]}')).toBeNull();
    expect(classifyFigureFence("", "<!DOCTYPE html>\n<html><body><svg viewBox='0 0 4 4'></svg></body></html>")).toBeNull();
    // …but an unlabelled block that IS a drawing still gets drawn.
    expect(classifyFigureFence("", "  <svg viewBox=\"0 0 560 340\"><circle r=\"4\"/></svg>")).toBe("svg");
    expect(classifyFigureFence("", "flowchart LR\n  A --> B")).toBe("mermaid");
  });

  it("holds a novel fence open while it streams", () => {
    const streaming = normalizeLessonMarkdown("```atom\n<svg viewBox=\"0 0 10 10\"><ci", true);
    expect(streaming).toContain("```figureloading");
    expect(streaming).not.toContain("<ci");
  });
});

describe("validateSvgFigure", () => {
  it("repairs a drawing that is missing its frame", () => {
    const report = validateSvgFigure('<svg><desc>Cell</desc><circle cx="5" cy="5" r="4"/></svg>');
    expect(report.ok).toBe(true);
    expect(report.svg).toContain('viewBox="0 0 560 340"');
    expect(report.svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(report.caption).toBe("Cell");
  });

  it("closes truncated markup instead of dropping the drawing", () => {
    const report = validateSvgFigure('<svg viewBox="0 0 560 340"><circle cx="5" cy="5" r="4"');
    expect(report.ok).toBe(true);
    expect(report.svg.trim().endsWith("</svg>")).toBe(true);
    expect(report.issues).toContain("closed-truncated-markup");
  });

  it("refuses markup with no geometry at all", () => {
    expect(validateSvgFigure("<p>not a drawing</p>").ok).toBe(false);
    expect(validateSvgFigure("<svg viewBox='0 0 10 10'><g></g></svg>").ok).toBe(false);
    expect(validateSvgFigure("").ok).toBe(false);
  });

  it("falls back to the first label when there is no desc", () => {
    const report = validateSvgFigure('<svg viewBox="0 0 10 10"><circle r="4"/><text x="1" y="1">Nucleus</text></svg>');
    expect(report.ok).toBe(true);
    expect(report.caption).toBe("Nucleus");
    expect(report.labels).toBe(1);
  });
});

describe("theme-safe paint", () => {
  it("keeps the hue of a colour and pulls it into a legible band", () => {
    const safe = themeSafePaint("#000000") ?? themeSafePaint("#f5b800");
    expect(safe).toMatch(/^#[0-9a-f]{6}$/);
    // A near-black chromatic colour must not stay near-black (dark mode).
    const dark = themeSafePaint("#3a0d0d");
    expect(dark).not.toBeNull();
    const light = themeSafePaint("#fff6d8");
    expect(light).not.toBeNull();
    expect(dark).not.toBe(light);
  });

  it("treats neutrals as ink so the theme can own them", () => {
    expect(themeSafePaint("#808080")).toBeNull();
    expect(themeSafePaint("#000000")).toBeNull();
    expect(themeSafePaint("gray")).toBeNull();
  });
});

describe("normalizeSvgInk", () => {
  it("washes an opaque neutral slab into the theme ink", () => {
    const out = normalizeSvgInk(
      '<svg viewBox="0 0 10 10"><ellipse cx="5" cy="5" rx="4" ry="2" fill="#808080"/><text x="1" y="1" fill="#333">Milky Way</text><circle cx="2" cy="2" r="1" fill="none" stroke="#000"/></svg>',
    );
    expect(out).toContain('fill="currentColor" fill-opacity="0.12"');
    expect(out).toContain('<text x="1" y="1" fill="currentColor">Milky Way</text>');
    expect(out).toContain('fill="none"');
    expect(out).toContain('stroke="currentColor"');
    expect(out).not.toContain("#808080");
    expect(out).not.toContain("#333");
  });

  it("keeps a small chromatic mark solid so it does not vanish", () => {
    const out = normalizeSvgInk('<svg viewBox="0 0 560 340"><circle cx="458" cy="114" r="7" fill="#2b7fff"/></svg>');
    expect(out).toMatch(/fill="#[0-9a-f]{6}"/);
    expect(out).not.toContain("fill-opacity");
  });

  it("tints a large chromatic area instead of flooding it", () => {
    const out = normalizeSvgInk('<svg viewBox="0 0 560 340"><ellipse cx="280" cy="170" rx="230" ry="120" fill="#2b7fff"/></svg>');
    expect(out).toContain('fill-opacity="0.5"');
  });

  it("keeps gradients and arrow markers intact", () => {
    const out = normalizeSvgInk(
      '<svg><defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs><marker id="a"><path d="M0 1L9 5L0 9z" fill="#000"/></marker><path d="M0 0L9 9" stroke="url(#g)"/></svg>',
    );
    expect(out).toContain('fill="#000"');
    expect(out).toContain('stop-color="#fff"');
    expect(out).toContain('stroke="url(#g)"');
  });

  it("respects an explicit fill-opacity", () => {
    const out = normalizeSvgInk('<rect width="4" height="4" fill="#123456" fill-opacity="0.3"/>');
    expect(out).toContain('fill-opacity="0.3"');
    expect(out.match(/fill-opacity/g)).toHaveLength(1);
  });

  it("never washes a label", () => {
    const out = normalizeSvgInk('<svg viewBox="0 0 560 340"><text x="4" y="4" fill="#101010">nucleus</text></svg>');
    expect(out).toContain('fill="currentColor">nucleus</text>');
    expect(out).not.toContain("fill-opacity");
  });
});

describe("prepareModelSvg", () => {
  it("returns themed, sanitized markup for a real drawing", () => {
    const prepared = prepareModelSvg(ATOM_SVG);
    expect(prepared).not.toBeNull();
    expect(prepared!.caption).toBe("Bohr model of a lithium atom");
    expect(prepared!.svg).toContain("<svg");
    expect(prepared!.svg).toContain("nucleus");
    // Every mark in an atom is small, so none of them may be faded out.
    expect(prepared!.svg).not.toContain('fill-opacity="0.12"');
    expect(prepared!.svg).toContain('stroke="currentColor"');
  });

  it("returns null for markup that cannot be drawn", () => {
    expect(prepareModelSvg("<script>alert(1)</script>")).toBeNull();
    expect(prepareModelSvg("<svg viewBox='0 0 4 4'></svg>")).toBeNull();
  });
});
