// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarkdownLesson } from "./MarkdownLesson";

const BOHR_ATOM = [
  "Here is the atom you asked me to draw.",
  "",
  "```svg",
  '<svg viewBox="0 0 560 340" xmlns="http://www.w3.org/2000/svg">',
  "<desc>Bohr model of a lithium atom: 3 protons and 4 neutrons in the nucleus, 3 electrons in two shells</desc>",
  '<ellipse cx="280" cy="170" rx="210" ry="80" fill="none" stroke="#000000" stroke-width="1.4" transform="rotate(-32 280 170)"/>',
  '<ellipse cx="280" cy="170" rx="210" ry="80" fill="none" stroke="#000000" stroke-width="1.4" transform="rotate(32 280 170)"/>',
  '<g class="hl"><circle cx="280" cy="170" r="32" fill="#f5b800" stroke="#000000" stroke-width="1.6"/></g>',
  '<circle cx="458" cy="114" r="7" fill="#2b7fff"/>',
  '<circle cx="102" cy="226" r="7" fill="#2b7fff"/>',
  '<circle cx="280" cy="40" r="7" fill="#2b7fff"/>',
  '<text x="280" y="175" text-anchor="middle" font-size="12" fill="#000000">nucleus</text>',
  '<text x="352" y="92" font-size="13" fill="#000000">electron</text>',
  '<text x="56" y="316" font-size="12" fill="#000000" opacity="0.75">schematic · not to scale</text>',
  "</svg>",
  "```",
].join("\n");

describe("drawn figures end to end", () => {
  it("renders a requested drawing as a figure plate, not as code", () => {
    const html = renderToStaticMarkup(<MarkdownLesson content={BOHR_ATOM} />);

    expect(html).toContain("figure-card");
    expect(html).toContain("dora-svg-figure");
    // The <desc> becomes the plate title.
    expect(html).toContain("Bohr model of a lithium atom");
    // The labels survive the theming pass.
    expect(html).toContain("nucleus");
    expect(html).toContain("electron");
    // …and it did NOT degrade into a raw code block.
    expect(html).not.toContain("language-svg");
    expect(html).not.toContain("<pre");
    expect(html).toContain("Copy figure source");
  });

  it("keeps every small mark solid so particles do not fade away", () => {
    const html = renderToStaticMarkup(<MarkdownLesson content={BOHR_ATOM} />);
    // Electrons are 7-unit marks: a 12% wash would make them invisible.
    expect(html).not.toContain('fill-opacity="0.12"');
    expect(html).toMatch(/fill="#[0-9a-f]{6}"/);
    // Line work and labels are re-inked to the theme.
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('fill="currentColor"');
  });

  it("renders the same figure when the model uses an unfamiliar fence", () => {
    const html = renderToStaticMarkup(
      <MarkdownLesson content={`\`\`\`atom\n${BOHR_ATOM.split("\n").slice(3, -1).join("\n")}\n\`\`\``} />
    );
    expect(html).toContain("dora-svg-figure");
    expect(html).toContain("nucleus");
    expect(html).not.toContain("language-atom");
  });

  it("falls back to a copyable source block when the drawing has no geometry", () => {
    const html = renderToStaticMarkup(
      <MarkdownLesson content={'```svg\n<svg viewBox="0 0 10 10"></svg>\n```'} />,
    );
    expect(html).toContain("Copy");
    expect(html).not.toContain("dora-svg-figure");
  });
});
