import { describe, expect, it } from "vitest";
import { migrateStorybookSettings } from "./storybookSettings";
import { DEFAULT_APPEARANCE, resolveThemeDef } from "./themes";
import type { Settings } from "./types";

const oldAppearance = { ...DEFAULT_APPEARANCE, font: "editorial", surface: "grain", radius: "balanced" } as const;
describe("Doraemon storybook upgrade", () => {
  it("upgrades former defaults without changing provider settings or visibility", () => {
    const original: Partial<Settings> = { theme: "atelier", providerId: "custom", customBaseUrl: "https://example.test", appearance: { ...oldAppearance, catEnabled: false } };
    const migrated = migrateStorybookSettings(original)!;
    expect(migrated.theme).toBe("doraemon");
    expect(migrated.appearance?.font).toBe("modern");
    expect(migrated.appearance?.catEnabled).toBe(false);
    expect(migrated.providerId).toBe("custom");
    expect(migrated.customBaseUrl).toBe(original.customBaseUrl);
    expect(original.theme).toBe("atelier");
    expect(original.appearance?.font).toBe("editorial");
  });
  it("preserves explicitly chosen themes, overrides, and accessibility preferences", () => {
    for (const theme of ["midnight", "custom-favourite"]) {
      const input = { theme, appearance: { ...oldAppearance, catSize: "small" as const, accentOverride: "#ffcc00" } };
      const migrated = migrateStorybookSettings(input)!;
      expect(migrated.theme).toBe(theme);
      expect(migrated.appearance).toEqual(input.appearance);
    }
  });
  it("runs once, allowing the old theme to be deliberately selected afterwards", () => {
    const input = { experienceVersion: 1, theme: "atelier", appearance: oldAppearance };
    expect(migrateStorybookSettings(input)).toBe(input);
    expect(migrateStorybookSettings(undefined)).toBeUndefined();
  });
  it("resolves the new built-in theme and modern defaults", () => {
    expect(resolveThemeDef("doraemon").name).toBe("Doraemon");
    expect(DEFAULT_APPEARANCE.font).toBe("modern");
    expect(DEFAULT_APPEARANCE.catEnabled).toBe(true);
  });
});
