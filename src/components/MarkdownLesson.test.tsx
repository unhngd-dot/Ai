import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarkdownLesson } from "./MarkdownLesson";

describe("MarkdownLesson math in callouts", () => {
  it("renders math in a single-line checkpoint instead of extracting KaTeX text", () => {
    const html = renderToStaticMarkup(
      <MarkdownLesson content={"> [!check] Try $f(x,y)=x^2+y^2$ and $xy$."} />,
    );

    expect(html.match(/class="katex"/g)).toHaveLength(2);
    expect(html).not.toContain("f(x,y)=x2+y2f(x,y)=x^2+y^2f(x,y)=x2+y2");
  });

  it("renders math in a multiline callout body", () => {
    const html = renderToStaticMarkup(
      <MarkdownLesson content={"> [!check] Your turn\n> Try $f(x,y)=x^2+y^2$ and $xy$."} />,
    );

    expect(html.match(/class="katex"/g)).toHaveLength(2);
    expect(html).toContain("Your turn");
  });

  it("keeps display equations inside callouts", () => {
    const html = renderToStaticMarkup(
      <MarkdownLesson content={"> [!check] Try this:\n>\n> $$\n> f(x,y)=x^2+y^2\n> $$"} />,
    );

    expect(html).toContain("katex-display");
    expect(html).not.toContain("f(x,y)=x2+y2f(x,y)=x^2+y^2f(x,y)=x2+y2");
  });
});
