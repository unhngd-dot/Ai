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
    },
  },
};

export function getTheme(id?: string): DoraemonTheme {
  if (id && id in DORAEMON_THEMES) {
    return DORAEMON_THEMES[id as ThemeId];
  }
  return DORAEMON_THEMES["doraemon-sky"];
}
