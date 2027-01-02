// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarkdownLesson } from "./MarkdownLesson";
import { DIAGRAM_DEMO_MARKDOWN } from "@/lib/diagramDemo";

describe("figure gallery", () => {
  it("renders every declarative fence onto the shared figure plate", () => {
    const html = renderToStaticMarkup(<MarkdownLesson content={DIAGRAM_DEMO_MARKDOWN} />);
    expect(html).toContain("figure-card-header");
    expect(html).toContain("figure-card-tools");
    expect(html).toContain("Monthly rainfall");
    expect(html).toContain("A simple food web");
    expect(html).toContain("Energy in a 100 W bulb");
    expect(html).toContain("How a proof flows");
  });

  it("draws the model-written SVG plates instead of falling back to source", () => {
    const html = renderToStaticMarkup(<MarkdownLesson content={DIAGRAM_DEMO_MARKDOWN} />);
    expect(html).toContain("dora-svg-figure");
    // The unit circle, the galaxy and the atom all carry their own caption.
    expect(html).toContain("Unit circle with the radius r highlighted");
    expect(html).toContain("Milky Way, face-on schematic");
    expect(html).toContain("Bohr model of a lithium atom");
    expect(html).toContain("nucleus");
    // No drawn figure may be sitting unrendered as a code block.
    expect(html).not.toContain("language-svg");
  });
});
