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
      "--bg-canvas": "#fcfdff",
      "--bg-sidebar": "#f0f7fc",
      "--bg-elevated": "#ffffff",
      "--bg-composer": "#ffffff",
      "--bg-user-bubble": "#eaf5fc",
      "--bg-hover": "rgba(0, 159, 232, 0.07)",
      "--bg-subtle": "#f3f8fc",
      "--border-subtle": "rgba(15, 45, 74, 0.08)",
      "--border-strong": "rgba(0, 159, 232, 0.28)",
      "--text-primary": "#0f2233",
      "--text-secondary": "#3e566d",
      "--text-muted": "#72899e",
      "--dora-blue": "#009fe8",
      "--dora-blue-soft": "rgba(0, 159, 232, 0.12)",
      "--dora-red": "#e60012",
      "--dora-bell": "#f5b800",
      "--dora-door": "#f06292",
      "--shadow-composer": "0 10px 34px -8px rgba(12, 52, 88, 0.10), 0 2px 6px rgba(12, 52, 88, 0.04)",
      "--shadow-card": "0 4px 16px -4px rgba(12, 52, 88, 0.06)",
      "--bg-aurora":
        "radial-gradient(58rem 38rem at 10% -12%, rgba(0, 159, 232, 0.10), transparent 62%), radial-gradient(48rem 34rem at 92% 4%, rgba(245, 184, 0, 0.10), transparent 58%), radial-gradient(44rem 40rem at 50% 118%, rgba(240, 98, 146, 0.08), transparent 62%)",
      "--dot-grid": "rgba(15, 45, 74, 0.055)",
      "--grain-opacity": "0.035",
      "--accent-1": "#009fe8",
      "--accent-2": "#f5b800",
      "--ring": "rgba(0, 159, 232, 0.35)",
      "--shadow-float":
        "0 20px 55px -14px rgba(12, 52, 88, 0.18), 0 4px 14px rgba(12, 52, 88, 0.06)",
      "--surface-hi": "rgba(255, 255, 255, 0.72)",
      "--glow": "rgba(0, 159, 232, 0.16)",
      "--bubble-user": "linear-gradient(135deg, #009fe8 0%, #4cc3f7 100%)",
      "--avatar-ring": "linear-gradient(135deg, #f5b800, #009fe8)",
      "--btn-gradient": "linear-gradient(135deg, #009fe8, #2fc4f0)",
      "--header-line":
        "linear-gradient(90deg, transparent, rgba(0, 159, 232, 0.45), rgba(245, 184, 0, 0.45), transparent)",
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
      "--text-muted": "#7d8590",
      "--dora-blue": "#0093d8",
      "--dora-blue-soft": "rgba(0, 147, 216, 0.12)",
      "--dora-red": "#e01e37",
      "--dora-bell": "#eba800",
      "--dora-door": "#e85d88",
      "--shadow-composer": "0 10px 32px -8px rgba(34, 28, 18, 0.09), 0 2px 6px rgba(34, 28, 18, 0.04)",
      "--shadow-card": "0 4px 16px -4px rgba(34, 28, 18, 0.06)",
      "--bg-aurora":
        "radial-gradient(58rem 38rem at 12% -12%, rgba(234, 182, 84, 0.12), transparent 60%), radial-gradient(46rem 34rem at 90% 6%, rgba(224, 30, 55, 0.06), transparent 58%), radial-gradient(44rem 40rem at 55% 118%, rgba(0, 150, 224, 0.07), transparent 62%)",
      "--dot-grid": "rgba(32, 30, 24, 0.06)",
      "--grain-opacity": "0.04",
      "--accent-1": "#0093d8",
      "--accent-2": "#eba800",
      "--ring": "rgba(0, 147, 216, 0.35)",
      "--shadow-float":
        "0 20px 55px -14px rgba(34, 28, 18, 0.18), 0 4px 14px rgba(34, 28, 18, 0.06)",
      "--surface-hi": "rgba(255, 255, 255, 0.7)",
      "--glow": "rgba(0, 147, 216, 0.16)",
      "--bubble-user": "linear-gradient(135deg, #0093d8 0%, #4cb8e8 100%)",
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
      "--text-muted": "#8c7489",
      "--dora-blue": "#009fe8",
      "--dora-blue-soft": "rgba(0, 159, 232, 0.12)",
      "--dora-red": "#e60012",
      "--dora-bell": "#f5b800",
      "--dora-door": "#ec4899",
      "--shadow-composer": "0 10px 34px -8px rgba(88, 20, 56, 0.09), 0 2px 6px rgba(88, 20, 56, 0.04)",
      "--shadow-card": "0 4px 16px -4px rgba(88, 20, 56, 0.06)",
      "--bg-aurora":
        "radial-gradient(56rem 36rem at 12% -10%, rgba(240, 98, 146, 0.12), transparent 60%), radial-gradient(48rem 34rem at 90% 6%, rgba(0, 159, 232, 0.09), transparent 58%), radial-gradient(42rem 40rem at 55% 118%, rgba(245, 184, 0, 0.08), transparent 62%)",
      "--dot-grid": "rgba(74, 24, 48, 0.05)",
      "--grain-opacity": "0.035",
      "--accent-1": "#009fe8",
      "--accent-2": "#ec4899",
      "--ring": "rgba(0, 159, 232, 0.35)",
      "--shadow-float":
        "0 20px 55px -14px rgba(88, 20, 56, 0.18), 0 4px 14px rgba(88, 20, 56, 0.06)",
      "--surface-hi": "rgba(255, 255, 255, 0.72)",
      "--glow": "rgba(240, 98, 146, 0.16)",
      "--bubble-user": "linear-gradient(135deg, #009fe8 0%, #f06ba4 100%)",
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
      "--bg-canvas": "#11161f",
      "--bg-sidebar": "#0c1017",
      "--bg-elevated": "#18202d",
      "--bg-composer": "#192230",
      "--bg-user-bubble": "#1d2a3d",
      "--bg-hover": "rgba(56, 189, 248, 0.09)",
      "--bg-subtle": "#151d29",
      "--border-subtle": "rgba(226, 238, 255, 0.09)",
      "--border-strong": "rgba(41, 182, 246, 0.38)",
      "--text-primary": "#edf4fc",
      "--text-secondary": "#a9bcd1",
      "--text-muted": "#6e839b",
      "--dora-blue": "#29b6f6",
      "--dora-blue-soft": "rgba(41, 182, 246, 0.15)",
      "--dora-red": "#ff4d5a",
      "--dora-bell": "#ffd54f",
      "--dora-door": "#f472b6",
      "--shadow-composer": "0 14px 40px -8px rgba(0, 0, 0, 0.50), 0 2px 8px rgba(0, 0, 0, 0.35)",
      "--shadow-card": "0 6px 20px -4px rgba(0, 0, 0, 0.38)",
      "--bg-aurora":
        "radial-gradient(60rem 40rem at 12% -12%, rgba(41, 182, 246, 0.14), transparent 60%), radial-gradient(48rem 36rem at 90% 6%, rgba(244, 114, 182, 0.10), transparent 58%), radial-gradient(46rem 42rem at 55% 118%, rgba(255, 213, 79, 0.06), transparent 62%)",
      "--dot-grid": "rgba(226, 238, 255, 0.055)",
      "--grain-opacity": "0.05",
      "--accent-1": "#29b6f6",
      "--accent-2": "#ffd54f",
      "--ring": "rgba(41, 182, 246, 0.45)",
      "--shadow-float":
        "0 22px 60px -14px rgba(0, 0, 0, 0.55), 0 4px 16px rgba(0, 0, 0, 0.35)",
      "--surface-hi": "rgba(255, 255, 255, 0.08)",
      "--glow": "rgba(41, 182, 246, 0.2)",
      "--bubble-user": "linear-gradient(135deg, #0e8fd0 0%, #29b6f6 100%)",
      "--avatar-ring": "linear-gradient(135deg, #ffd54f, #29b6f6)",
      "--btn-gradient": "linear-gradient(135deg, #0e8fd0, #29b6f6)",
      "--header-line":
        "linear-gradient(90deg, transparent, rgba(41, 182, 246, 0.5), rgba(255, 213, 79, 0.4), transparent)",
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
