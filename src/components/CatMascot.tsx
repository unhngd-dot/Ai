import { useEffect, useMemo, useState } from "react";
import { CAT_NAME } from "../lib/brand";
import { useStore } from "../lib/store";
import { isDarkHex, resolveThemeDef } from "../lib/themes";
import { cn } from "../utils/cn";
import mikoLogo from "../assets/miko-logo.png";
import mikoLogoDark from "../assets/miko-logo-dark.png";

export type CatMood = "idle" | "thinking" | "writing" | "waiting" | "happy" | "sleepy" | "celebrate";

const MOOD_LABELS: Record<CatMood, string> = {
  idle: `${CAT_NAME}, ready to study`,
  thinking: `${CAT_NAME} is thinking…`,
  writing: `${CAT_NAME} is writing this out…`,
  waiting: `${CAT_NAME} is waiting for your answer`,
  happy: "That clicked!",
  sleepy: `${CAT_NAME} is napping softly`,
  celebrate: "Beautiful reasoning!",
};

// The artwork is the official logo, not a redrawn cat. The light asset is a
// transparent derivative of public/Miko.png; the dark asset only recolors
// linework for contrast. These paths are used only to cover and move the eyes.
const MIKO_FUR = "#f0462c";
const MIKO_CREAM = "#f4f3e8";
const MIKO_INK = "#111111";
const EYE_LEFT = "M 199.0 248.0 C 197.4 251.1 200.4 255.2 204.0 259.0 C 207.6 262.8 213.1 267.0 219.0 269.0 C 224.9 271.0 231.4 270.7 237.0 270.0 C 242.6 269.3 248.2 267.5 250.0 265.0 C 251.8 262.5 250.2 259.8 247.0 256.0 C 243.8 252.2 238.1 246.5 232.0 244.0 C 225.9 241.5 218.9 241.3 213.0 242.0 C 207.1 242.7 200.6 244.9 199.0 248.0 Z";
const EYE_RIGHT = "M 313.0 248.0 C 311.4 245.1 304.9 243.1 300.0 242.0 C 295.1 240.9 291.0 240.7 286.0 242.0 C 281.0 243.3 276.3 245.8 272.0 249.0 C 267.7 252.2 263.8 257.1 262.0 260.0 C 260.2 262.9 259.7 263.2 262.0 265.0 C 264.3 266.8 269.4 269.3 275.0 270.0 C 280.6 270.7 286.9 271.2 293.0 269.0 C 299.1 266.8 305.4 261.8 309.0 258.0 C 312.6 254.2 314.6 250.9 313.0 248.0 Z";
const PUPIL_LEFT = "M 225.0 246.0 C 224.9 246.0 226.2 249.7 226.0 250.0 C 225.8 250.3 222.4 251.1 222.0 251.0 C 221.6 250.9 220.2 247.9 220.0 248.0 C 219.8 248.1 218.1 252.1 218.0 253.0 C 217.9 253.9 218.7 262.2 219.0 263.0 C 219.3 263.8 222.5 267.0 223.0 267.0 C 223.5 267.0 227.6 263.5 228.0 263.0 C 228.4 262.5 229.0 259.8 229.0 259.0 C 229.0 258.2 228.2 250.8 228.0 250.0 C 227.8 249.2 225.1 246.0 225.0 246.0 Z";
const PUPIL_RIGHT = "M 287.0 246.0 C 286.9 246.0 284.2 249.2 284.0 250.0 C 283.8 250.8 282.9 258.2 283.0 259.0 C 283.1 259.8 284.6 263.6 285.0 264.0 C 285.4 264.4 289.5 266.1 290.0 266.0 C 290.5 265.9 292.8 263.7 293.0 263.0 C 293.2 262.3 294.1 254.9 294.0 254.0 C 293.9 253.1 292.2 248.2 292.0 248.0 C 291.8 247.8 290.4 250.9 290.0 251.0 C 289.6 251.1 286.2 250.3 286.0 250.0 C 285.8 249.7 287.1 246.0 287.0 246.0 Z";

const VIEW_BOXES = {
  wide: "110 130 292 244",
  avatar: "135 155 250 200",
} as const;

export function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return reduced;
}

function useCatScale(base: number) {
  const s = useStore();
  const size = s.settings.appearance?.catSize || "normal";
  const factor = size === "small" ? 0.72 : size === "large" ? 1.3 : 1;
  return Math.round(base * factor);
}

function useMikoLogo() {
  const s = useStore();
  const appearance = s.settings.appearance;
  return useMemo(() => {
    const theme = resolveThemeDef(s.settings.theme, appearance.savedThemes);
    const paperOverride = appearance.paperOverride?.trim() || "";
    const dark = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(paperOverride) ? isDarkHex(paperOverride) : theme.dark;
    return dark ? mikoLogoDark : mikoLogo;
  }, [s.settings.theme, appearance.savedThemes, appearance.paperOverride]);
}

function EyeCover() {
  return (
    <>
      <path d={EYE_LEFT} fill={MIKO_FUR} stroke={MIKO_FUR} strokeWidth="6" strokeLinejoin="round" />
      <path d={EYE_RIGHT} fill={MIKO_FUR} stroke={MIKO_FUR} strokeWidth="6" strokeLinejoin="round" />
    </>
  );
}

function OpenEyes({ pupilTransform }: { pupilTransform?: string }) {
  return (
    <>
      <EyeCover />
      <path d={EYE_LEFT} fill={MIKO_CREAM} />
      <path d={EYE_RIGHT} fill={MIKO_CREAM} />
      <g transform={pupilTransform}>
        <path d={PUPIL_LEFT} fill={MIKO_INK} />
        <path d={PUPIL_RIGHT} fill={MIKO_INK} />
      </g>
    </>
  );
}

function ClosedEyes({ happy = false }: { happy?: boolean }) {
  return (
    <>
      <EyeCover />
      <g fill="none" stroke={MIKO_INK} strokeWidth="3.2" strokeLinecap="round">
        {happy ? (
          <>
            <path d="M202 263 Q225 244 248 263" />
            <path d="M264 263 Q287 244 310 263" />
          </>
        ) : (
          <>
            <path d="M202 252 Q225 266 248 252" />
            <path d="M264 252 Q287 266 310 252" />
          </>
        )}
      </g>
    </>
  );
}

function MoodAccents({ mood }: { mood: CatMood }) {
  if (mood === "thinking" || mood === "writing") {
    return (
      <g className="miko-accent" fill={MIKO_FUR}>
        <circle cx="390" cy="164" r="4" />
        <circle className="miko-accent-delayed" cx="405" cy="145" r="6" opacity="0.65" />
      </g>
    );
  }
  if (mood === "waiting") {
    return (
      <path
        className="miko-accent"
        fill={MIKO_FUR}
        d="M112 158 L116 170 L128 174 L116 178 L112 190 L108 178 L96 174 L108 170 Z"
      />
    );
  }
  if (mood === "happy" || mood === "celebrate") {
    return (
      <g className="miko-accent" stroke={MIKO_FUR} strokeWidth="3" fill="none">
        <path d="M112 176 L98 160 M132 158 L126 140 M390 168 L404 152" />
      </g>
    );
  }
  return null;
}

type MikoVariant = keyof typeof VIEW_BOXES;

/** One shared artwork renderer for the full mascot and compact avatars. */
function MikoArtwork({
  mood,
  size,
  variant,
  className,
}: {
  mood: CatMood;
  size: number;
  variant: MikoVariant;
  className?: string;
}) {
  const logo = useMikoLogo();
  const reducedMotion = useReducedMotion();
  const isLooking = mood === "thinking" || mood === "writing" || mood === "waiting";
  const isClosed = mood === "happy" || mood === "sleepy" || mood === "celebrate";
  const isHappy = mood === "happy" || mood === "celebrate";
  const pupilTransform =
    mood === "thinking"
      ? "translate(4 -4)"
      : mood === "writing"
        ? "translate(3 4)"
        : mood === "waiting"
          ? "translate(-4 1)"
          : undefined;
  const height = variant === "avatar" ? size : Math.round(size * 0.84);

  return (
    <svg
      width={size}
      height={height}
      viewBox={VIEW_BOXES[variant]}
      fill="none"
      role="img"
      aria-label={`${CAT_NAME} the cat — ${MOOD_LABELS[mood]}`}
      className={cn(
        variant === "avatar" ? "cat-avatar shrink-0" : "cat-mascot",
        `cat-${mood}`,
        "overflow-visible",
        reducedMotion && "reduced-motion",
        className,
      )}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g className="miko-motion">
        <image href={logo} x="0" y="0" width="512" height="512" />
        {isLooking && (
          <g className="miko-look">
            <OpenEyes pupilTransform={pupilTransform} />
          </g>
        )}
        {isClosed ? (
          <g className="miko-closed">
            <ClosedEyes happy={isHappy} />
          </g>
        ) : (
          <g className="miko-blink">
            <ClosedEyes />
          </g>
        )}
        {variant === "wide" && <MoodAccents mood={mood} />}
      </g>
    </svg>
  );
}

export function CatMascot({
  mood = "idle",
  size = 120,
  className,
  showLabel = false,
}: {
  mood?: CatMood;
  size?: number;
  className?: string;
  showLabel?: boolean;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center", className)}>
      <MikoArtwork mood={mood} size={size} variant="wide" />
      {showLabel && (
        <span className="mt-1 font-mono text-[10.5px] tracking-wide text-ink3">
          {MOOD_LABELS[mood]}
        </span>
      )}
    </div>
  );
}

/** Stateful Miko — chooses the same shared artwork from live app state. */
export function LiveCat({ size = 116, className }: { size?: number; className?: string }) {
  const s = useStore();
  const scaledSize = useCatScale(size);
  const reducedMotion = useReducedMotion();
  const [flashHappy, setFlashHappy] = useState(false);
  const lastMsg = s.session?.messages[s.session?.messages.length - 1];

  useEffect(() => {
    if (reducedMotion) {
      setFlashHappy(false);
      return;
    }
    if (!s.busy && lastMsg?.role === "assistant" && lastMsg.content && !lastMsg.error) {
      setFlashHappy(true);
      const timer = setTimeout(() => setFlashHappy(false), 1700);
      return () => clearTimeout(timer);
    }
  }, [reducedMotion, s.busy, lastMsg?.id, lastMsg?.role, lastMsg?.content, lastMsg?.error]);

  let mood: CatMood = "idle";
  if (s.busy) mood = lastMsg?.content ? "writing" : "thinking";
  else if (flashHappy) mood = "celebrate";
  else if (s.awaiting) mood = "waiting";

  if (s.settings.appearance?.catEnabled === false) return null;
  return <CatMascot mood={mood} size={scaledSize} className={className} />;
}

/** Compact avatar uses the exact same renderer, crop, and mood logic. */
export function CatAvatar({ size = 26, mood = "idle" }: { size?: number; mood?: CatMood }) {
  const s = useStore();
  if (s.settings.appearance?.catEnabled === false) return null;
  return <MikoArtwork mood={mood} size={size} variant="avatar" />;
}
