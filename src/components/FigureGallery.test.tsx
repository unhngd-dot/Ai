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
});
