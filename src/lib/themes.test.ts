// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { applyThemeToDocument, DORAEMON_THEMES } from "./themes";

afterEach(() => {
  document.documentElement.removeAttribute("style");
  document.body.removeAttribute("style");
  document.head.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.remove());
});

function normalizedColor(property: "color" | "backgroundColor", value: string): string {
  const probe = document.createElement("span");
  probe.style[property] = value;
  return probe.style[property];
}

describe("global theme application", () => {
  it("applies and replaces every theme across global surfaces", () => {
    for (const theme of Object.values(DORAEMON_THEMES)) {
      applyThemeToDocument(theme);

      for (const [property, value] of Object.entries(theme.vars)) {
        expect(document.documentElement.style.getPropertyValue(property)).toBe(value);
      }
      expect(document.documentElement.style.colorScheme).toBe(theme.dark ? "dark" : "light");
      expect(document.documentElement.style.backgroundColor).toBe(
        normalizedColor("backgroundColor", theme.vars["--bg-canvas"])
      );
      expect(document.documentElement.style.color).toBe(
        normalizedColor("color", theme.vars["--text-primary"])
      );
      expect(document.body.style.backgroundColor).toBe(
        normalizedColor("backgroundColor", theme.vars["--bg-canvas"])
      );
      expect(document.body.style.color).toBe(
        normalizedColor("color", theme.vars["--text-primary"])
      );
      expect(document.head.querySelector('meta[name="theme-color"]')?.getAttribute("content")).toBe(
        theme.vars["--bg-canvas"]
      );
    }

    expect(document.head.querySelectorAll('meta[name="theme-color"]')).toHaveLength(1);
  });
});
