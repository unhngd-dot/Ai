import type { Settings } from "./types";

/** Upgrade only the former defaults. Never touch providers, keys, or custom themes. */
export function migrateStorybookSettings(input: Partial<Settings> | undefined): Partial<Settings> | undefined {
  if (!input || (input.experienceVersion ?? 0) >= 1) return input;
  const wasDefault = !input.theme || input.theme === "atelier";
  return {
    ...input,
    experienceVersion: 1,
    theme: wasDefault ? "doraemon" : input.theme,
    ...(input.appearance && wasDefault ? {
      appearance: {
        ...input.appearance,
        font: input.appearance.font === "editorial" ? "modern" : input.appearance.font,
        surface: input.appearance.surface === "grain" ? "plain" : input.appearance.surface,
        radius: input.appearance.radius === "balanced" ? "soft" : input.appearance.radius,
      },
    } : {}),
  };
}
