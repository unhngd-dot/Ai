// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { extractSvg, sanitizeMermaidSvg, sanitizeSvgFigure } from "./sanitizeSvg";

describe("sanitizeSvgFigure (model-authored SVG)", () => {
  it("keeps a clean labelled diagram intact", () => {
    const out = sanitizeSvgFigure(
      `<svg viewBox="0 0 200 100"><rect width="200" height="100" fill="#fff"/><text x="10" y="20">Force</text></svg>`,
    );
    expect(out).toContain("<svg");
    expect(out).toContain("Force");
    expect(out).toContain("<rect");
  });

  it("strips scripts, handlers, foreignObject and javascript: hrefs", () => {
    const evil = `<svg viewBox="0 0 10 10" onload="alert(1)">
      <script>alert(2)</script>
      <foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><div>hi</div></body></foreignObject>
      <a xlink:href="javascript:alert(3)"><text x="0" y="9">click</text></a>
      <circle cx="5" cy="5" r="4" onclick="alert(4)"/>
    </svg>`;
    const out = sanitizeSvgFigure(evil).toLowerCase();
    expect(out).not.toContain("<script");
    expect(out).not.toContain("onload");
    expect(out).not.toContain("onclick");
    expect(out).not.toContain("foreignobject");
    expect(out).not.toContain("javascript:");
    expect(out).toContain("<circle");
  });

  it("injects a viewBox when the model forgot one", () => {
    const out = sanitizeSvgFigure(`<svg width="300" height="150"><text x="0" y="9">x</text></svg>`);
    expect(out).toContain('viewBox="0 0 300 150"');
  });

  it("returns empty string for no-svg input", () => {
    expect(sanitizeSvgFigure("just some markdown")).toBe("");
    expect(sanitizeSvgFigure("")).toBe("");
  });
});

describe("sanitizeMermaidSvg", () => {
  it("keeps labels, markers and style but strips active content", () => {
    const mermaidish = `<svg viewBox="0 0 100 40"><style>.label{font-size:12px} .e{marker-end:url(#arrow)}</style>
      <defs><marker id="arrow"><path d="M0 0L10 5"/></marker></defs>
      <foreignObject width="100" height="20"><div xmlns="http://www.w3.org/1999/xhtml" class="label">Node A</div></foreignObject>
      <script>alert(1)</script>
      <a href="javascript:alert(2)"><text>link</text></a>
    </svg>`;
    const out = sanitizeMermaidSvg(mermaidish);
    const low = out.toLowerCase();
    expect(low).not.toContain("<script");
    expect(low).not.toContain("javascript:");
    expect(out).toContain("Node A");
    expect(out).toContain("url(#arrow)");
  });

  it("locks external CSS url() references to fragments", () => {
    const out = sanitizeMermaidSvg(
      `<svg viewBox="0 0 10 10"><style>.x{fill:url(https://evil.example/x)} .y{fill:url(#ok)}</style><rect width="10" height="10"/></svg>`,
    );
    expect(out).not.toContain("evil.example");
    expect(out).toContain("url(#ok)");
  });
});

describe("extractSvg", () => {
  it("pulls the svg element out of surrounding text", () => {
    expect(extractSvg("before <svg viewBox=\"0 0 1 1\"></svg> after")).toContain("<svg");
    expect(extractSvg("nope")).toBe("");
  });
});
