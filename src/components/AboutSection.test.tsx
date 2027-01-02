import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AboutSection } from "./AboutSection";

describe("AboutSection", () => {
  it("shows the creator, current version, API explanation, and copyright notice", () => {
    const html = renderToStaticMarkup(
      <AboutSection version="1.1.38" onOpenModelPicker={() => {}} />,
    );

    expect(html).toContain("@unhngd");
    expect(html).toContain('href="https://t.me/unhngd"');
    expect(html).toContain("doraemon-v1.1.38");
    expect(html).toContain("How the API works");
    expect(html).toContain("Unofficial fan project");
    expect(html).toContain("copyrighted character");
    expect(html).toContain("Original app code and UI");
  });
});
