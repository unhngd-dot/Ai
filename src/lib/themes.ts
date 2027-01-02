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

/**
 * Four disciplined themes sharing one surface grammar:
 * neutral canvas, one accent family, crisp 1px borders, low-contrast elevation.
 * Doraemon's SVG keeps its vivid classic colors independently of these tokens.
 */
export const DORAEMON_THEMES: Record<ThemeId, DoraemonTheme> = {
  "doraemon-sky": {
    id: "doraemon-sky",
    name: "Doraemon Sky",
    subtitle: "Crisp porcelain & classic 22nd-century sky blue",
    dark: false,
    vars: {
      "--bg-canvas": "#f7f9fc",
      "--bg-sidebar": "#f1f4f8",
      "--bg-elevated": "#ffffff",
      "--bg-composer": "#ffffff",
      "--bg-user-bubble": "#e9f2fb",
      "--bg-hover": "rgba(15, 23, 42, 0.04)",
      "--bg-subtle": "#f3f6fa",
      "--border-subtle": "rgba(15, 23, 42, 0.09)",
      "--border-strong": "rgba(11, 131, 207, 0.30)",
      "--text-primary": "#141c2b",
      "--text-secondary": "#475569",
      /* 4.99:1 on the canvas — the previous #6b788b landed at 3.9:1, which
         fails AA for the 11–12px metadata this token carries. */
      "--text-muted": "#5f6d80",
      "--dora-blue": "#0b83cf",
      "--dora-blue-soft": "rgba(11, 131, 207, 0.09)",
      "--dora-red": "#dc2626",
      "--dora-bell": "#d99a00",
      "--dora-door": "#db2777",
      "--accent-text": "#0a6ba8",
      "--door-text": "#b21e64",
      "--bell-text": "#9a6b00",
      "--primary-button-bg": "#0b74b8",
      "--primary-button-text": "#ffffff",
      "--shadow-composer": "0 1px 2px rgba(16, 24, 40, 0.04), 0 8px 24px -18px rgba(16, 24, 40, 0.20)",
      "--shadow-card": "0 1px 2px rgba(16, 24, 40, 0.04), 0 4px 12px -8px rgba(16, 24, 40, 0.12)",
      "--bg-aurora":
        "radial-gradient(46rem 28rem at 18% -14%, rgba(11, 131, 207, 0.055), transparent 62%), radial-gradient(40rem 26rem at 88% -8%, rgba(217, 154, 0, 0.035), transparent 60%)",
      "--dot-grid": "rgba(15, 23, 42, 0.03)",
      "--grain-opacity": "0",
      "--accent-1": "#0b83cf",
      "--accent-2": "#d99a00",
      "--ring": "rgba(11, 131, 207, 0.25)",
      "--shadow-float":
        "0 14px 36px -20px rgba(16, 24, 40, 0.22), 0 1px 3px rgba(16, 24, 40, 0.05)",
      "--surface-hi": "rgba(255, 255, 255, 0.92)",
      "--glow": "rgba(11, 131, 207, 0.12)",
      "--bubble-user": "var(--bg-user-bubble)",
      "--avatar-ring": "rgba(11, 131, 207, 0.22)",
      "--btn-gradient": "#0b74b8",
      "--header-line": "rgba(11, 131, 207, 0.18)",
    },
  },
  "nobita-warm": {
    id: "nobita-warm",
    name: "Afternoon Sketchbook",
    subtitle: "Warm paper & ink-blue accents",
    dark: false,
    vars: {
      "--bg-canvas": "#faf9f6",
      "--bg-sidebar": "#f3f1eb",
      "--bg-elevated": "#ffffff",
      "--bg-composer": "#ffffff",
      "--bg-user-bubble": "#f2eee6",
      "--bg-hover": "rgba(28, 37, 48, 0.04)",
      "--bg-subtle": "#f5f3ee",
      "--border-subtle": "rgba(32, 30, 24, 0.09)",
      "--border-strong": "rgba(0, 137, 204, 0.30)",
      "--text-primary": "#1c232c",
      "--text-secondary": "#4e5663",
      "--text-muted": "#6d727d",
      "--dora-blue": "#008acf",
      "--dora-blue-soft": "rgba(0, 138, 207, 0.09)",
      "--dora-red": "#d81e36",
      "--dora-bell": "#c98f00",
      "--dora-door": "#d94f7b",
      "--accent-text": "#00689e",
      "--door-text": "#b0325d",
      "--bell-text": "#946800",
      "--primary-button-bg": "#0077ad",
      "--primary-button-text": "#ffffff",
      "--shadow-composer": "0 1px 2px rgba(34, 28, 18, 0.04), 0 8px 24px -18px rgba(34, 28, 18, 0.20)",
      "--shadow-card": "0 1px 2px rgba(34, 28, 18, 0.04), 0 4px 12px -8px rgba(34, 28, 18, 0.13)",
      "--bg-aurora":
        "radial-gradient(46rem 28rem at 16% -14%, rgba(201, 143, 0, 0.06), transparent 62%), radial-gradient(40rem 26rem at 88% -8%, rgba(0, 138, 207, 0.04), transparent 60%)",
      "--dot-grid": "rgba(32, 30, 24, 0.03)",
      "--grain-opacity": "0",
      "--accent-1": "#008acf",
      "--accent-2": "#c98f00",
      "--ring": "rgba(0, 138, 207, 0.26)",
      "--shadow-float":
        "0 14px 36px -20px rgba(34, 28, 18, 0.22), 0 1px 3px rgba(34, 28, 18, 0.05)",
      "--surface-hi": "rgba(255, 255, 255, 0.92)",
      "--glow": "rgba(0, 138, 207, 0.12)",
      "--bubble-user": "var(--bg-user-bubble)",
      "--avatar-ring": "rgba(0, 138, 207, 0.20)",
      "--btn-gradient": "#0077ad",
      "--header-line": "rgba(0, 138, 207, 0.16)",
    },
  },
  "anywhere-rose": {
    id: "anywhere-rose",
    name: "Anywhere Door",
    subtitle: "Airy cloud white with a hint of Dokodemo pink",
    dark: false,
    vars: {
      "--bg-canvas": "#fdfafb",
      "--bg-sidebar": "#f9f2f5",
      "--bg-elevated": "#ffffff",
      "--bg-composer": "#ffffff",
      "--bg-user-bubble": "#fbeef4",
      "--bg-hover": "rgba(74, 24, 48, 0.04)",
      "--bg-subtle": "#faf4f7",
      "--border-subtle": "rgba(74, 24, 48, 0.09)",
      "--border-strong": "rgba(0, 143, 214, 0.30)",
      "--text-primary": "#241b24",
      "--text-secondary": "#584a57",
      "--text-muted": "#786a76",
      "--dora-blue": "#009fe8",
      "--dora-blue-soft": "rgba(0, 159, 232, 0.10)",
      "--dora-red": "#e60012",
      "--dora-bell": "#d99a00",
      "--dora-door": "#e0488c",
      "--accent-text": "#0069a6",
      "--door-text": "#b21e64",
      "--bell-text": "#9a6b00",
      "--primary-button-bg": "#0079b0",
      "--primary-button-text": "#ffffff",
      "--shadow-composer": "0 1px 2px rgba(88, 20, 56, 0.04), 0 8px 24px -18px rgba(88, 20, 56, 0.18)",
      "--shadow-card": "0 1px 2px rgba(88, 20, 56, 0.04), 0 4px 12px -8px rgba(88, 20, 56, 0.12)",
      "--bg-aurora":
        "radial-gradient(46rem 28rem at 16% -14%, rgba(224, 72, 140, 0.05), transparent 62%), radial-gradient(40rem 26rem at 88% -8%, rgba(0, 159, 232, 0.045), transparent 60%)",
      "--dot-grid": "rgba(74, 24, 48, 0.03)",
      "--grain-opacity": "0",
      "--accent-1": "#009fe8",
      "--accent-2": "#e0488c",
      "--ring": "rgba(0, 143, 214, 0.26)",
      "--shadow-float":
        "0 14px 36px -20px rgba(88, 20, 56, 0.20), 0 1px 3px rgba(88, 20, 56, 0.05)",
      "--surface-hi": "rgba(255, 255, 255, 0.92)",
      "--glow": "rgba(0, 159, 232, 0.12)",
      "--bubble-user": "var(--bg-user-bubble)",
      "--avatar-ring": "rgba(224, 72, 140, 0.20)",
      "--btn-gradient": "#0079b0",
      "--header-line": "rgba(0, 143, 214, 0.16)",
    },
  },
  "starlight-dark": {
    id: "starlight-dark",
    name: "22nd-Century Night",
    subtitle: "Deep studio slate with luminous cerulean",
    dark: true,
    vars: {
      "--bg-canvas": "#0e141c",
      "--bg-sidebar": "#0b1017",
      "--bg-elevated": "#151d27",
      "--bg-composer": "#151d27",
      "--bg-user-bubble": "#1d2937",
      "--bg-hover": "rgba(226, 232, 240, 0.06)",
      "--bg-subtle": "#121a24",
      "--border-subtle": "rgba(226, 232, 240, 0.09)",
      "--border-strong": "rgba(96, 165, 250, 0.34)",
      "--text-primary": "#eef3f9",
      "--text-secondary": "#b3c0d0",
      "--text-muted": "#8594a7",
      "--dora-blue": "#5aa9f0",
      "--dora-blue-soft": "rgba(90, 169, 240, 0.13)",
      "--dora-red": "#f27581",
      "--dora-bell": "#f0b53c",
      "--dora-door": "#e879a9",
      "--accent-text": "#7cc0f8",
      "--door-text": "#f090bd",
      "--bell-text": "#f0bd55",
      "--primary-button-bg": "#2f7fc9",
      "--primary-button-text": "#ffffff",
      "--shadow-composer": "0 1px 2px rgba(0, 0, 0, 0.25), 0 10px 26px -18px rgba(0, 0, 0, 0.55)",
      "--shadow-card": "0 1px 2px rgba(0, 0, 0, 0.22), 0 4px 12px -8px rgba(0, 0, 0, 0.45)",
      "--bg-aurora":
        "radial-gradient(46rem 28rem at 14% -14%, rgba(90, 169, 240, 0.075), transparent 62%), radial-gradient(40rem 26rem at 88% -8%, rgba(240, 181, 60, 0.03), transparent 60%)",
      "--dot-grid": "rgba(226, 232, 240, 0.03)",
      "--grain-opacity": "0",
      "--accent-1": "#5aa9f0",
      "--accent-2": "#f0b53c",
      "--ring": "rgba(96, 165, 250, 0.38)",
      "--shadow-float":
        "0 16px 40px -20px rgba(0, 0, 0, 0.65), 0 1px 3px rgba(0, 0, 0, 0.25)",
      "--surface-hi": "rgba(255, 255, 255, 0.05)",
      "--glow": "rgba(90, 169, 240, 0.14)",
      "--bubble-user": "var(--bg-user-bubble)",
      "--avatar-ring": "rgba(90, 169, 240, 0.24)",
      "--btn-gradient": "#2f7fc9",
      "--header-line": "rgba(90, 169, 240, 0.18)",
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
