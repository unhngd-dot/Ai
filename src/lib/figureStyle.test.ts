import { describe, expect, it } from "vitest";
import { inlineThemeColors, parseSvgColor, styleFigureSvg } from "./figureStyle";

describe("Claude-style figure normalization", () => {
  it("folds black line work onto the theme ink", () => {
    const out = styleFigureSvg('<svg viewBox="0 0 560 320"><path d="M10 10H200" stroke="#000" stroke-width="1.4" fill="none"/></svg>');
    expect(out).toContain('stroke="currentColor"');
    expect(out).not.toContain("#000");
  });

  it("removes background plates so the drawing floats on the page", () => {
    const out = styleFigureSvg(
      '<svg viewBox="0 0 560 320"><rect x="0" y="0" width="560" height="320" fill="#ffffff"/><circle cx="100" cy="100" r="40" stroke="#111" fill="none"/></svg>',
    );
    expect(out).toContain('fill="none"');
    expect(out).not.toContain("#ffffff");
    const pct = styleFigureSvg('<svg viewBox="0 0 100 100"><rect width="100%" height="100%" fill="#f4f4f4"/></svg>');
    expect(pct).toContain('fill="none"');
  });

  it("maps saturated hues into the theme accents via style", () => {
    const out = styleFigureSvg('<svg viewBox="0 0 100 100"><path d="M0 0H50" stroke="#e03131" fill="none"/></svg>');
    expect(out).toContain("stroke:var(--accent)");
    expect(out).not.toContain('stroke="#e03131"');
    const cool = styleFigureSvg('<svg viewBox="0 0 100 100"><path d="M0 0H50" stroke="#1971c2" fill="none"/></svg>');
    expect(cool).toContain("stroke:var(--accent-2)");
  });

  it("turns pale washes into faint accent tints and greys into ink tints", () => {
    const planet = styleFigureSvg('<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="30" fill="#a8d6e5" stroke="#087eae" stroke-width="2"/></svg>');
    expect(planet).toContain("fill:var(--accent-2)");
    expect(planet).toContain('fill-opacity="0.32"');
    const grey = styleFigureSvg('<svg viewBox="0 0 100 100"><rect x="5" y="5" width="40" height="20" fill="#999999" stroke="none"/></svg>');
    expect(grey).toContain('fill="currentColor"');
    expect(grey).toContain('fill-opacity="0.22"');
  });

  it("keeps drafting conventions the model already used", () => {
    const svg =
      '<svg viewBox="0 0 560 340"><g class="hl"><rect x="10" y="10" width="80" height="40" fill="none"/></g>' +
      '<line x1="0" y1="60" x2="200" y2="60" stroke="#333" stroke-dasharray="5 4"/>' +
      '<line x1="0" y1="80" x2="200" y2="80" stroke="currentColor" stroke-dasharray="16 4 4 4"/></svg>';
    const out = styleFigureSvg(svg);
    expect(out).toContain('class="hl"');
    expect(out).toContain('stroke-dasharray="5 4"');
    expect(out).toContain('stroke-dasharray="16 4 4 4"');
    expect(out).toContain('stroke="currentColor"');
  });

  it("softens heavy strokes but leaves the drafting hand alone", () => {
    expect(styleFigureSvg('<svg viewBox="0 0 10 10"><path d="M0 0H9" stroke="#000" stroke-width="3"/></svg>')).toContain('stroke-width="1.8"');
    expect(styleFigureSvg('<svg viewBox="0 0 10 10"><path d="M0 0H9" stroke="#000" stroke-width="1.4"/></svg>')).toContain('stroke-width="1.4"');
  });

  it("normalizes colors hidden in style attributes and rgb() values", () => {
    const out = styleFigureSvg('<svg viewBox="0 0 10 10"><text x="1" y="5" style="fill:#c92a2a" font-size="13">A</text></svg>');
    expect(out).toContain("fill:var(--accent)");
    const rgb = styleFigureSvg('<svg viewBox="0 0 10 10"><text x="1" y="5" fill="rgb(40, 40, 40)" font-size="13">B</text></svg>');
    expect(rgb).toContain('fill="currentColor"');
    const safe = styleFigureSvg('<svg viewBox="0 0 10 10"><path d="M0 0H9" fill="url(#grad)" stroke="none"/></svg>');
    expect(safe).toContain('fill="url(#grad)"');
  });

  it("parses colors in hex, rgb and hsl forms", () => {
    expect(parseSvgColor("#e03131")?.s).toBeGreaterThan(0.5);
    expect(parseSvgColor("rgba(0, 0, 0, 0.5)")?.a).toBe(0.5);
    expect(parseSvgColor("hsl(210, 60%, 40%)")?.h).toBe(210);
    expect(parseSvgColor("banana")).toBeNull();
  });

  it("restyles a whole messy model drawing into the drafting language", () => {
    // The way models actually emit engineering views today: white plate,
    // black outlines, one red view, heavy strokes, hard-coded hexes.
    const messy =
      '<svg viewBox="0 0 560 340">' +
      '<rect width="560" height="340" fill="#fefefe"/>' +
      '<rect x="360" y="40" width="150" height="110" fill="none" stroke="#000000" stroke-width="2.5"/>' +
      '<line x1="360" y1="80" x2="510" y2="80" stroke="#000000" stroke-width="2" stroke-dasharray="6 4"/>' +
      '<g stroke="#e03131" stroke-width="3"><path d="M120 240 L210 160 L300 240" fill="none"/></g>' +
      '<text x="435" y="170" font-size="13" fill="#333333" text-anchor="middle">Top view</text>' +
      '<text x="205" y="265" font-size="12" fill="#e03131" text-anchor="middle">44.7</text>' +
      "</svg>";
    const out = styleFigureSvg(messy);
    expect(out).not.toContain("#fefefe"); // plate gone
    expect(out).not.toContain("#000000"); // ink folded
    expect(out).not.toContain("#e03131"); // rainbow accent folded
    expect(out).toContain('stroke="currentColor"');
    expect(out).toContain("stroke:var(--accent)");
    expect(out).toContain('stroke-dasharray="6 4"'); // hidden lines kept
    expect(out).not.toContain('stroke-width="2.5"'); // hand softened
    expect(out).not.toContain('stroke-width="3"');
    expect(out).toContain("Top view");
  });

  it("resolves theme tokens to concrete colors for downloads", () => {
    const out = inlineThemeColors('stroke="currentColor" style="fill:var(--accent-2);stroke:var(--accent)"', {
      ink: "#1b1915",
      paper: "#fdfaf3",
      accent: "#a03618",
      accent2: "#0f6259",
      accent3: "#926608",
    });
    expect(out).toBe('stroke="#1b1915" style="fill:#0f6259;stroke:#a03618"');
  });
});
