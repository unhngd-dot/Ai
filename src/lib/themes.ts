import type { ThemeId } from "./types";

export interface DoraemonTheme {
  id: ThemeId;
  name: string;
  subtitle: string;
  dark: boolean;
  vars: {
    "--bg-canvas": string;
    "--bg-sidebar": string;
    "--bg-elevated": string;
    "--bg-composer": string;
    "--bg-user-bubble": string;
    "--bg-hover": string;
    "--bg-subtle": string;
    "--border-subtle": string;
    "--border-strong": string;
    "--text-primary": string;
    "--text-secondary": string;
    "--text-muted": string;
    "--dora-blue": string;
    "--dora-blue-soft": string;
    "--dora-red": string;
    "--dora-bell": string;
    "--dora-door": string;
    "--accent-text": string;
    "--door-text": string;
    "--bell-text": string;
    "--primary-button-bg": string;
    "--primary-button-text": string;
    "--shadow-composer": string;
    "--shadow-card": string;
    /* Ambient art direction */
    "--bg-aurora": string;
    "--dot-grid": string;
    "--grain-opacity": string;
    "--accent-1": string;
    "--accent-2": string;
    "--ring": string;
    "--shadow-float": string;
    "--surface-hi": string;
    "--glow": string;
    "--bubble-user": string;
    "--avatar-ring": string;
    "--btn-gradient": string;
    "--header-line": string;
  };
}

export const DORAEMON_THEMES: Record<ThemeId, DoraemonTheme> = {
  "doraemon-sky": {
    id: "doraemon-sky",
    name: "Doraemon Sky",
    subtitle: "Crisp porcelain & classic 22nd-century sky blue",
    dark: false,
    vars: {
      "--bg-canvas": "#f8fafc",
      "--bg-sidebar": "#f5f7fa",
      "--bg-elevated": "#ffffff",
      "--bg-composer": "#ffffff",
      "--bg-user-bubble": "#e8eef5",
      "--bg-hover": "rgba(15, 23, 42, 0.045)",
      "--bg-subtle": "#f1f5f9",
      "--border-subtle": "rgba(15, 23, 42, 0.09)",
      "--border-strong": "rgba(37, 99, 235, 0.28)",
      "--text-primary": "#172033",
      "--text-secondary": "#475569",
      "--text-muted": "#64748b",
      "--dora-blue": "#2563eb",
      "--dora-blue-soft": "rgba(37, 99, 235, 0.09)",
      "--dora-red": "#e11d48",
      "--dora-bell": "#f59e0b",
      "--dora-door": "#ec4899",
      "--accent-text": "#1d4ed8",
      "--door-text": "#be185d",
      "--bell-text": "#a16207",
      "--primary-button-bg": "#1d4ed8",
      "--primary-button-text": "#ffffff",
      "--shadow-composer": "0 1px 2px rgba(15, 23, 42, 0.04), 0 16px 36px -24px rgba(15, 23, 42, 0.22)",
      "--shadow-card": "0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 20px -16px rgba(15, 23, 42, 0.14)",
      "--bg-aurora":
        "radial-gradient(58rem 38rem at 10% -12%, rgba(37, 99, 235, 0.07), transparent 62%), radial-gradient(48rem 34rem at 92% 4%, rgba(245, 158, 11, 0.06), transparent 58%), radial-gradient(44rem 40rem at 50% 118%, rgba(236, 72, 153, 0.04), transparent 62%)",
      "--dot-grid": "rgba(15, 23, 42, 0.04)",
      "--grain-opacity": "0.02",
      "--accent-1": "#2563eb",
      "--accent-2": "#f59e0b",
      "--ring": "rgba(37, 99, 235, 0.28)",
      "--shadow-float":
        "0 18px 50px -24px rgba(15, 23, 42, 0.20), 0 2px 8px rgba(15, 23, 42, 0.05)",
      "--surface-hi": "rgba(255, 255, 255, 0.84)",
      "--glow": "rgba(37, 99, 235, 0.12)",
      "--bubble-user": "var(--primary-button-bg)",
      "--avatar-ring": "linear-gradient(135deg, #f59e0b, #2563eb)",
      "--btn-gradient": "linear-gradient(135deg, #1d4ed8, #3b82f6)",
      "--header-line":
        "linear-gradient(90deg, transparent, rgba(37, 99, 235, 0.28), rgba(245, 158, 11, 0.24), transparent)",
    },
  },
  "nobita-warm": {
    id: "nobita-warm",
    name: "Afternoon Sketchbook",
    subtitle: "Warm Claude-inspired paper with Doraemon ink",
    dark: false,
    vars: {
      "--bg-canvas": "#faf8f4",
      "--bg-sidebar": "#f2efe8",
      "--bg-elevated": "#ffffff",
      "--bg-composer": "#ffffff",
      "--bg-user-bubble": "#efeae0",
      "--bg-hover": "rgba(28, 37, 48, 0.05)",
      "--bg-subtle": "#f4f1ea",
      "--border-subtle": "rgba(32, 30, 24, 0.09)",
      "--border-strong": "rgba(0, 150, 224, 0.32)",
      "--text-primary": "#1b222a",
      "--text-secondary": "#4c5561",
      "--text-muted": "#626772",
      "--dora-blue": "#0093d8",
      "--dora-blue-soft": "rgba(0, 147, 216, 0.12)",
      "--dora-red": "#e01e37",
      "--dora-bell": "#eba800",
      "--dora-door": "#e85d88",
      "--accent-text": "#0069a6",
      "--door-text": "#be185d",
      "--bell-text": "#a16207",
      "--primary-button-bg": "#007cae",
      "--primary-button-text": "#ffffff",
      "--shadow-composer": "0 1px 2px rgba(34, 28, 18, 0.04), 0 12px 30px -20px rgba(34, 28, 18, 0.18)",
      "--shadow-card": "0 1px 2px rgba(34, 28, 18, 0.04), 0 8px 20px -16px rgba(34, 28, 18, 0.15)",
      "--bg-aurora":
        "radial-gradient(58rem 38rem at 12% -12%, rgba(234, 182, 84, 0.12), transparent 60%), radial-gradient(46rem 34rem at 90% 6%, rgba(224, 30, 55, 0.06), transparent 58%), radial-gradient(44rem 40rem at 55% 118%, rgba(0, 150, 224, 0.07), transparent 62%)",
      "--dot-grid": "rgba(32, 30, 24, 0.06)",
      "--grain-opacity": "0.04",
      "--accent-1": "#0093d8",
      "--accent-2": "#eba800",
      "--ring": "rgba(0, 147, 216, 0.35)",
      "--shadow-float":
        "0 18px 50px -24px rgba(34, 28, 18, 0.22), 0 2px 8px rgba(34, 28, 18, 0.06)",
      "--surface-hi": "rgba(255, 255, 255, 0.7)",
      "--glow": "rgba(0, 147, 216, 0.16)",
      "--bubble-user": "var(--primary-button-bg)",
      "--avatar-ring": "linear-gradient(135deg, #eba800, #0093d8)",
      "--btn-gradient": "linear-gradient(135deg, #0093d8, #38b6e8)",
      "--header-line":
        "linear-gradient(90deg, transparent, rgba(0, 147, 216, 0.45), rgba(235, 168, 0, 0.45), transparent)",
    },
  },
  "anywhere-rose": {
    id: "anywhere-rose",
    name: "Anywhere Door",
    subtitle: "Airy cloud white with Dokodemo Door pink & sky",
    dark: false,
    vars: {
      "--bg-canvas": "#fffcfd",
      "--bg-sidebar": "#fdf2f6",
      "--bg-elevated": "#ffffff",
      "--bg-composer": "#ffffff",
      "--bg-user-bubble": "#fcebf2",
      "--bg-hover": "rgba(240, 98, 146, 0.08)",
      "--bg-subtle": "#fbf3f6",
      "--border-subtle": "rgba(74, 24, 48, 0.08)",
      "--border-strong": "rgba(240, 98, 146, 0.34)",
      "--text-primary": "#231824",
      "--text-secondary": "#574355",
      "--text-muted": "#765f74",
      "--dora-blue": "#009fe8",
      "--dora-blue-soft": "rgba(0, 159, 232, 0.12)",
      "--dora-red": "#e60012",
      "--dora-bell": "#f5b800",
      "--dora-door": "#ec4899",
      "--accent-text": "#0069a6",
      "--door-text": "#be185d",
      "--bell-text": "#a16207",
      "--primary-button-bg": "#007cae",
      "--primary-button-text": "#ffffff",
      "--shadow-composer": "0 1px 2px rgba(88, 20, 56, 0.04), 0 12px 30px -20px rgba(88, 20, 56, 0.18)",
      "--shadow-card": "0 1px 2px rgba(88, 20, 56, 0.04), 0 8px 20px -16px rgba(88, 20, 56, 0.15)",
      "--bg-aurora":
        "radial-gradient(56rem 36rem at 12% -10%, rgba(240, 98, 146, 0.12), transparent 60%), radial-gradient(48rem 34rem at 90% 6%, rgba(0, 159, 232, 0.09), transparent 58%), radial-gradient(42rem 40rem at 55% 118%, rgba(245, 184, 0, 0.08), transparent 62%)",
      "--dot-grid": "rgba(74, 24, 48, 0.05)",
      "--grain-opacity": "0.035",
      "--accent-1": "#009fe8",
      "--accent-2": "#ec4899",
      "--ring": "rgba(0, 159, 232, 0.35)",
      "--shadow-float":
        "0 18px 50px -24px rgba(88, 20, 56, 0.22), 0 2px 8px rgba(88, 20, 56, 0.06)",
      "--surface-hi": "rgba(255, 255, 255, 0.72)",
      "--glow": "rgba(240, 98, 146, 0.16)",
      "--bubble-user": "var(--primary-button-bg)",
      "--avatar-ring": "linear-gradient(135deg, #f5b800, #ec4899)",
      "--btn-gradient": "linear-gradient(135deg, #009fe8, #f06ba4)",
      "--header-line":
        "linear-gradient(90deg, transparent, rgba(0, 159, 232, 0.4), rgba(240, 98, 146, 0.45), transparent)",
    },
  },
  "starlight-dark": {
    id: "starlight-dark",
    name: "22nd-Century Night",
    subtitle: "Deep starlight studio with luminous cerulean & bell gold",
    dark: true,
    vars: {
      "--bg-canvas": "#0f141b",
      "--bg-sidebar": "#0b1118",
      "--bg-elevated": "#151d28",
      "--bg-composer": "#151d28",
      "--bg-user-bubble": "#1e293b",
      "--bg-hover": "rgba(148, 163, 184, 0.08)",
      "--bg-subtle": "#111923",
      "--border-subtle": "rgba(226, 232, 240, 0.09)",
      "--border-strong": "rgba(96, 165, 250, 0.35)",
      "--text-primary": "#f1f5f9",
      "--text-secondary": "#b6c2d1",
      "--text-muted": "#8a9aad",
      "--dora-blue": "#60a5fa",
      "--dora-blue-soft": "rgba(96, 165, 250, 0.13)",
      "--dora-red": "#fb7185",
      "--dora-bell": "#fbbf24",
      "--dora-door": "#f472b6",
      "--accent-text": "#60a5fa",
      "--door-text": "#f472b6",
      "--bell-text": "#fbbf24",
      "--primary-button-bg": "#3b82f6",
      "--primary-button-text": "#ffffff",
      "--shadow-composer": "0 1px 2px rgba(0, 0, 0, 0.25), 0 14px 34px -20px rgba(0, 0, 0, 0.55)",
      "--shadow-card": "0 1px 2px rgba(0, 0, 0, 0.22), 0 8px 20px -16px rgba(0, 0, 0, 0.45)",
      "--bg-aurora":
        "radial-gradient(60rem 40rem at 12% -12%, rgba(96, 165, 250, 0.10), transparent 60%), radial-gradient(48rem 36rem at 90% 6%, rgba(244, 114, 182, 0.06), transparent 58%), radial-gradient(46rem 42rem at 55% 118%, rgba(251, 191, 36, 0.04), transparent 62%)",
      "--dot-grid": "rgba(226, 232, 240, 0.04)",
      "--grain-opacity": "0.025",
      "--accent-1": "#60a5fa",
      "--accent-2": "#fbbf24",
      "--ring": "rgba(96, 165, 250, 0.4)",
      "--shadow-float":
        "0 20px 55px -24px rgba(0, 0, 0, 0.65), 0 2px 8px rgba(0, 0, 0, 0.25)",
      "--surface-hi": "rgba(255, 255, 255, 0.06)",
      "--glow": "rgba(96, 165, 250, 0.16)",
      "--bubble-user": "var(--primary-button-bg)",
      "--avatar-ring": "linear-gradient(135deg, #fbbf24, #60a5fa)",
      "--btn-gradient": "linear-gradient(135deg, #2563eb, #60a5fa)",
      "--header-line":
        "linear-gradient(90deg, transparent, rgba(96, 165, 250, 0.35), rgba(251, 191, 36, 0.25), transparent)",
    },
  },
};

export function getTheme(id?: string): DoraemonTheme {
  if (id && id in DORAEMON_THEMES) {
    return DORAEMON_THEMES[id as ThemeId];
  }
  return DORAEMON_THEMES["doraemon-sky"];
}

/** Apply the theme to global surfaces as well as the app container.
 *
 * AndroidUpdateModal is a sibling of DoraemonApp, so container-scoped CSS
 * variables would otherwise leave that dialog on the default light theme.
 */
export function applyThemeToDocument(theme: DoraemonTheme, doc?: Document): void {
  const target = doc ?? (typeof document === "undefined" ? undefined : document);
  if (!target) return;

  const root = target.documentElement;
  const canvasColor = theme.vars["--bg-canvas"];
  const textColor = theme.vars["--text-primary"];

  for (const [property, value] of Object.entries(theme.vars)) {
    root.style.setProperty(property, value);
  }
  root.style.colorScheme = theme.dark ? "dark" : "light";
  root.style.backgroundColor = canvasColor;
  root.style.color = textColor;

  target.body.style.backgroundColor = canvasColor;
  target.body.style.color = textColor;

  let meta = target.head.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = target.createElement("meta");
    meta.setAttribute("name", "theme-color");
    target.head.appendChild(meta);
  }
  meta.setAttribute("content", canvasColor);
}
