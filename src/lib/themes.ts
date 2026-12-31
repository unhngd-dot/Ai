import type {
  AppearanceSettings,
  BuiltinThemeId,
  ContentWidth,
  CustomThemePreset,
  FontPreset,
  RadiusStyle,
  SurfaceStyle,
  ThemeId,
} from "./types";

export interface ThemeDef {
  id: BuiltinThemeId;
  name: string;
  vibe: string;
  dark: boolean;
  desk: string;
  rail: string;
  paper: string;
  paper2: string;
  ink: string;
  ink2: string;
  ink3: string;
  accent: string;
  accent2: string;
  accent3: string;
  mark: string;
  ok: string;
  warn: string;
  err: string;
}

export const BUILTIN_THEMES: ThemeDef[] = [
  {
    id: "doraemon", name: "Doraemon", vibe: "Blue skies & storybook afternoons", dark: false,
    desk: "#f8f6ee", rail: "#edf6fa", paper: "#fffefa", paper2: "#f0f7fb",
    ink: "#243d50", ink2: "#456071", ink3: "#647d8a", accent: "#007cad",
    accent2: "#bc485d", accent3: "#8a670c", mark: "rgba(255, 216, 100, 0.38)",
    ok: "#237655", warn: "#956b0c", err: "#b33b4e",
  },
  /* ---- Light ---- */
  {
    id: "atelier",
    name: "Atelier",
    vibe: "Warm ivory manuscript",
    dark: false,
    desk: "#e6dfd1",
    rail: "#f2ece0",
    paper: "#fdfaf3",
    paper2: "#f4efe4",
    ink: "#1b1915",
    ink2: "#403a31",
    ink3: "#6b6356",
    accent: "#a03618",
    accent2: "#0f6259",
    accent3: "#926608",
    mark: "rgba(235, 188, 74, 0.38)",
    ok: "#256840",
    warn: "#9a660a",
    err: "#ab2e24",
  },
  {
    id: "sage",
    name: "Sage",
    vibe: "Botanical library linen",
    dark: false,
    desk: "#dce4da",
    rail: "#e8eee6",
    paper: "#fcfcf8",
    paper2: "#eef3ec",
    ink: "#17211c",
    ink2: "#36453d",
    ink3: "#5d6e64",
    accent: "#185e47",
    accent2: "#9c4123",
    accent3: "#8c6a10",
    mark: "rgba(182, 214, 126, 0.42)",
    ok: "#1d6b47",
    warn: "#97670c",
    err: "#a83328",
  },
  {
    id: "nordic",
    name: "Nordic",
    vibe: "Crisp Scandinavian frost",
    dark: false,
    desk: "#dde4ec",
    rail: "#eaeff5",
    paper: "#f8fafc",
    paper2: "#eef2f7",
    ink: "#151d28",
    ink2: "#354254",
    ink3: "#607085",
    accent: "#1e50b8",
    accent2: "#0e7478",
    accent3: "#a45c0c",
    mark: "rgba(147, 197, 253, 0.42)",
    ok: "#1c6b4a",
    warn: "#9c6308",
    err: "#b42d2d",
  },
  {
    id: "sakura",
    name: "Washi",
    vibe: "Soft Japanese stationery",
    dark: false,
    desk: "#ecdfe3",
    rail: "#f5ecef",
    paper: "#fdf8f9",
    paper2: "#f6edf0",
    ink: "#23171e",
    ink2: "#4b3642",
    ink3: "#7c6170",
    accent: "#b53355",
    accent2: "#364b99",
    accent3: "#996412",
    mark: "rgba(244, 168, 188, 0.4)",
    ok: "#266b4c",
    warn: "#9e670b",
    err: "#b52a36",
  },
  {
    id: "solar",
    name: "Solar",
    vibe: "Sunlit archival parchment",
    dark: false,
    desk: "#e4dcc6",
    rail: "#efe8d5",
    paper: "#fdf6e3",
    paper2: "#f3ebd4",
    ink: "#252019",
    ink2: "#4c4335",
    ink3: "#756a58",
    accent: "#b8500a",
    accent2: "#127479",
    accent3: "#8f6f05",
    mark: "rgba(238, 199, 88, 0.44)",
    ok: "#2d7142",
    warn: "#a36805",
    err: "#b83324",
  },

  /* ---- Dark ---- */
  {
    id: "midnight",
    name: "Midnight",
    vibe: "Warm obsidian & copper",
    dark: true,
    desk: "#090b0f",
    rail: "#10141c",
    paper: "#161b24",
    paper2: "#1d2330",
    ink: "#eee8dc",
    ink2: "#c7c0b0",
    ink3: "#908979",
    accent: "#ea7d4a",
    accent2: "#4ecab6",
    accent3: "#dfb448",
    mark: "rgba(218, 168, 68, 0.26)",
    ok: "#6cc28e",
    warn: "#e0b048",
    err: "#ec7565",
  },
  {
    id: "blueprint",
    name: "Blueprint",
    vibe: "Prussian architectural navy",
    dark: true,
    desk: "#07111f",
    rail: "#0b182b",
    paper: "#102138",
    paper2: "#172c4a",
    ink: "#e8f1fb",
    ink2: "#b6cae2",
    ink3: "#7c98ba",
    accent: "#59c4f7",
    accent2: "#f0b94b",
    accent3: "#6cd9b2",
    mark: "rgba(89, 196, 247, 0.24)",
    ok: "#5ec99a",
    warn: "#eab84a",
    err: "#f07b72",
  },
  {
    id: "blackboard",
    name: "Blackboard",
    vibe: "University slate & chalk",
    dark: true,
    desk: "#0b120f",
    rail: "#101b17",
    paper: "#15231e",
    paper2: "#1c2e28",
    ink: "#ede9dd",
    ink2: "#c4c2b6",
    ink3: "#899188",
    accent: "#e8a849",
    accent2: "#67cca4",
    accent3: "#df8476",
    mark: "rgba(232, 168, 73, 0.26)",
    ok: "#6ed09c",
    warn: "#e8b44c",
    err: "#ea7a6c",
  },
  {
    id: "espresso",
    name: "Espresso",
    vibe: "Late-night study coffee",
    dark: true,
    desk: "#0e0b09",
    rail: "#16110e",
    paper: "#1d1713",
    paper2: "#261e19",
    ink: "#f0e7d8",
    ink2: "#cabca9",
    ink3: "#948470",
    accent: "#e28b46",
    accent2: "#7ec09a",
    accent3: "#d9b454",
    mark: "rgba(226, 139, 70, 0.25)",
    ok: "#7cc297",
    warn: "#e2b24e",
    err: "#e97564",
  },
  {
    id: "obsidian",
    name: "Obsidian",
    vibe: "Pure high-contrast dark",
    dark: true,
    desk: "#050507",
    rail: "#0b0b0f",
    paper: "#121217",
    paper2: "#1b1b22",
    ink: "#f3f2ee",
    ink2: "#c8c7c2",
    ink3: "#8e8d89",
    accent: "#f26b5b",
    accent2: "#58c4cb",
    accent3: "#e5c058",
    mark: "rgba(242, 107, 91, 0.25)",
    ok: "#6ac993",
    warn: "#e5b84b",
    err: "#f26b5b",
  },
];

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  font: "modern",
  fontSize: 16.5,
  surface: "plain",
  width: "standard",
  radius: "soft",
  catEnabled: true,
  catSize: "normal",
  accentOverride: "",
  accent2Override: "",
  paperOverride: "",
  railOverride: "",
  inkOverride: "",
  savedThemes: [],
};

export const ACCENT_SWATCHES: { name: string; hex: string }[] = [
  { name: "Oxblood", hex: "#a03618" },
  { name: "Viridian", hex: "#0f6259" },
  { name: "Cobalt", hex: "#2563eb" },
  { name: "Pine", hex: "#1b6b4a" },
  { name: "Plum", hex: "#8b326c" },
  { name: "Amber", hex: "#c26d0a" },
  { name: "Copper", hex: "#e57845" },
  { name: "Sky", hex: "#38a3dc" },
  { name: "Crimson", hex: "#c43043" },
  { name: "Slate", hex: "#475569" },
];

export const FONT_PRESETS: Record<
  FontPreset,
  { name: string; sample: string; display: string; text: string; mono: string }
> = {
  editorial: {
    name: "Editorial",
    sample: "Bookish serif",
    display: '"Fraunces", Georgia, "Times New Roman", serif',
    text: '"Newsreader", Georgia, "Times New Roman", serif',
    mono: '"JetBrains Mono", ui-monospace, Menlo, monospace',
  },
  modern: {
    name: "Modern Sans",
    sample: "Clean textbook",
    display: '"Plus Jakarta Sans", "Inter", system-ui, sans-serif',
    text: '"Inter", system-ui, -apple-system, sans-serif',
    mono: '"JetBrains Mono", ui-monospace, Menlo, monospace',
  },
  academic: {
    name: "Academic",
    sample: "Classic journal",
    display: '"Newsreader", Georgia, serif',
    text: '"Newsreader", Georgia, serif',
    mono: '"JetBrains Mono", ui-monospace, Menlo, monospace',
  },
  mono: {
    name: "Notebook Mono",
    sample: "Technical draft",
    display: '"JetBrains Mono", ui-monospace, Menlo, monospace',
    text: '"JetBrains Mono", ui-monospace, Menlo, monospace',
    mono: '"JetBrains Mono", ui-monospace, Menlo, monospace',
  },
};

export const SURFACE_STYLES: { id: SurfaceStyle; name: string; hint: string }[] = [
  { id: "plain", name: "Plain", hint: "Flat matte" },
  { id: "grain", name: "Paper", hint: "Fine fiber" },
  { id: "dots", name: "Dot grid", hint: "Study pad" },
  { id: "grid", name: "Drafting", hint: "Graph grid" },
  { id: "ruled", name: "Ruled", hint: "Lined page" },
];

export const CONTENT_WIDTHS: Record<ContentWidth, { name: string; value: string }> = {
  narrow: { name: "Compact", value: "40rem" },
  standard: { name: "Standard", value: "46rem" },
  wide: { name: "Wide", value: "56rem" },
};

export const RADIUS_STYLES: Record<RadiusStyle, { name: string; card: string; control: string }> = {
  sharp: { name: "Crisp", card: "4px", control: "3px" },
  balanced: { name: "Balanced", card: "12px", control: "7px" },
  soft: { name: "Soft", card: "20px", control: "12px" },
};

/* ---------------- color math helpers ---------------- */
function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(clean)) return null;
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number) {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

function mixHex(a: string, b: string, weightB: number): string {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  if (!ra || !rb) return a;
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(ra[0] + (rb[0] - ra[0]) * w, ra[1] + (rb[1] - ra[1]) * w, ra[2] + (rb[2] - ra[2]) * w);
}

export function isDarkHex(hex: string): boolean {
  const rgb = hexToRgb(hex);
  if (!rgb) return false;
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  return lum < 0.45;
}

function rgba(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return `rgba(128,128,128,${alpha})`;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

export function resolveThemeDef(themeId: ThemeId, saved: CustomThemePreset[] = []): ThemeDef {
  const mappedId = themeId === "night" ? "midnight" : themeId === "paper" ? "atelier" : themeId;
  const builtin = BUILTIN_THEMES.find((t) => t.id === mappedId);
  if (builtin) return builtin;

  const custom = saved.find((t) => t.id === mappedId);
  if (custom) {
    return customPresetToThemeDef(custom);
  }
  return BUILTIN_THEMES[0];
}

export function customPresetToThemeDef(c: CustomThemePreset): ThemeDef {
  const dark = isDarkHex(c.paper);
  const paper2 = dark ? mixHex(c.paper, "#ffffff", 0.055) : mixHex(c.paper, c.ink, 0.045);
  const desk = dark ? mixHex(c.rail, "#000000", 0.35) : mixHex(c.rail, c.ink, 0.07);
  return {
    id: "atelier",
    name: c.name,
    vibe: "Custom preset",
    dark,
    desk,
    rail: c.rail,
    paper: c.paper,
    paper2,
    ink: c.ink,
    ink2: mixHex(c.ink, c.paper, 0.22),
    ink3: mixHex(c.ink, c.paper, 0.46),
    accent: c.accent,
    accent2: c.accent2,
    accent3: mixHex(c.accent, c.accent2, 0.5),
    mark: rgba(c.accent, dark ? 0.24 : 0.18),
    ok: dark ? "#6cc28e" : "#256840",
    warn: dark ? "#e0b048" : "#9a660a",
    err: dark ? "#ec7565" : "#ab2e24",
  };
}

/** Applies the active theme + appearance overrides live to `<html>` CSS variables. */
export function applyThemeToDom(themeId: ThemeId, appearanceRaw?: Partial<AppearanceSettings>) {
  if (typeof document === "undefined") return;
  const ap: AppearanceSettings = { ...DEFAULT_APPEARANCE, ...(appearanceRaw || {}) };
  const base = resolveThemeDef(themeId, ap.savedThemes);

  const paper = hexToRgb(ap.paperOverride) ? ap.paperOverride : base.paper;
  const dark = hexToRgb(ap.paperOverride) ? isDarkHex(paper) : base.dark;
  const rail = hexToRgb(ap.railOverride)
    ? ap.railOverride
    : hexToRgb(ap.paperOverride)
      ? dark
        ? mixHex(paper, "#000000", 0.22)
        : mixHex(paper, "#000000", 0.05)
      : base.rail;
  const desk = hexToRgb(ap.paperOverride) || hexToRgb(ap.railOverride)
    ? dark
      ? mixHex(rail, "#000000", 0.35)
      : mixHex(rail, "#000000", 0.06)
    : base.desk;
  const paper2 = hexToRgb(ap.paperOverride)
    ? dark
      ? mixHex(paper, "#ffffff", 0.06)
      : mixHex(paper, "#000000", 0.045)
    : base.paper2;
  const flippedPolarity = hexToRgb(ap.paperOverride) && dark !== base.dark;
  const ink = hexToRgb(ap.inkOverride)
    ? ap.inkOverride
    : flippedPolarity
      ? dark
        ? "#eee8dc"
        : "#1b1915"
      : base.ink;
  const ink2 = hexToRgb(ap.inkOverride) || hexToRgb(ap.paperOverride) ? mixHex(ink, paper, 0.22) : base.ink2;
  const ink3 = hexToRgb(ap.inkOverride) || hexToRgb(ap.paperOverride) ? mixHex(ink, paper, 0.45) : base.ink3;
  const accent = hexToRgb(ap.accentOverride) ? ap.accentOverride : base.accent;
  const accent2 = hexToRgb(ap.accent2Override) ? ap.accent2Override : base.accent2;
  const mark = hexToRgb(ap.accentOverride) ? rgba(accent, dark ? 0.25 : 0.2) : base.mark;

  const font = FONT_PRESETS[ap.font] ?? FONT_PRESETS.editorial;
  const width = CONTENT_WIDTHS[ap.width] ?? CONTENT_WIDTHS.standard;
  const rad = RADIUS_STYLES[ap.radius] ?? RADIUS_STYLES.balanced;
  const fontSize = Math.max(13.5, Math.min(20, Number(ap.fontSize) || 16.5));

  const root = document.documentElement;
  root.dataset.theme = String(themeId);
  root.dataset.surface = ap.surface || "grain";
  root.classList.toggle("night", dark);

  const vars: Record<string, string> = {
    "--desk": desk,
    "--rail": rail,
    "--paper": paper,
    "--paper-2": paper2,
    "--raise": dark ? rgba(ink, 0.05) : rgba(ink, 0.045),
    "--line": dark ? rgba(ink, 0.13) : rgba(ink, 0.12),
    "--line-soft": dark ? rgba(ink, 0.07) : rgba(ink, 0.065),
    "--line-hard": dark ? rgba(ink, 0.28) : rgba(ink, 0.26),
    "--ink": ink,
    "--ink-2": ink2,
    "--ink-3": ink3,
    "--accent": accent,
    "--accent-2": accent2,
    "--accent-3": base.accent3,
    "--mark": mark,
    "--ok": base.ok,
    "--warn": base.warn,
    "--err": base.err,
    "--shadow-1": dark
      ? "0 1px 3px rgba(0, 0, 0, 0.45)"
      : "0 1px 2px rgba(34, 28, 18, 0.05), 0 3px 10px -2px rgba(34, 28, 18, 0.06)",
    "--shadow-2": dark
      ? "0 4px 12px rgba(0, 0, 0, 0.5), 0 20px 44px -14px rgba(0, 0, 0, 0.72)"
      : "0 4px 10px rgba(34, 28, 18, 0.08), 0 18px 40px -14px rgba(34, 28, 18, 0.2)",
    "--font-display": font.display,
    "--font-text": font.text,
    "--font-mono": font.mono,
    "--lesson-size": `${fontSize}px`,
    "--content-max": width.value,
    "--radius-card": rad.card,
    "--radius-ctrl": rad.control,
  };

  for (const [k, v] of Object.entries(vars)) {
    root.style.setProperty(k, v);
  }
}
