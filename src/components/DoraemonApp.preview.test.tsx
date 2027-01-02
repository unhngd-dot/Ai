import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DoraemonApp } from "@/components/DoraemonApp";
import { UpdateProvider } from "@/components/AndroidUpdateChecker";

describe("UI preview smoke", () => {
  it("renders the seeded preview workspace without crashing", () => {
    const html = renderToStaticMarkup(
      <UpdateProvider>
        <DoraemonApp demoMode />
      </UpdateProvider>
    );
    expect(html).toContain("Intuition behind derivatives");
    expect(html).toContain("4D Pocket");
  });
});
