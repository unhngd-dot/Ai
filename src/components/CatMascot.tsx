import { useEffect, useMemo, useState } from "react";
import { CAT_NAME } from "../lib/brand";
import { useStore } from "../lib/store";
import { cn } from "../utils/cn";

export type CatMood = "idle" | "thinking" | "writing" | "waiting" | "happy" | "sleepy" | "celebrate";

const MOOD_LABELS: Record<CatMood, string> = {
  idle: `${CAT_NAME}, ready to study`,
  thinking: "Miko is thinking…",
  writing: "Miko is writing this out…",
  waiting: "Miko is waiting for your answer",
  happy: "That clicked!",
  sleepy: "Miko is napping softly",
  celebrate: "Beautiful reasoning!",
};

/** Live cat color field — defaults to the drawn vermilion, blends softly with custom accents. */
function useCatColors() {
  const s = useStore();
  return useMemo(() => {
    const accent = (s.settings.appearance?.accentOverride || "").trim();
    const dark =
      typeof document !== "undefined" && document.documentElement.classList.contains("night");
    // Match the logo's orange, warm cream, and near-black linework by default.
    const fur = accent && /^#[0-9a-f]{6}$/i.test(accent) ? accent : "#f0462c";
    const cream = "#f4f3e8";
    const ink = dark ? "#f2ece0" : "#111111";
    return { fur, cream, ink };
  }, [s.settings.appearance?.accentOverride, s.settings.theme]);
}

/** Resolves the user's preferred cat display scale. */
function useCatScale(base: number) {
  const s = useStore();
  const size = s.settings.appearance?.catSize || "normal";
  const factor = size === "small" ? 0.72 : size === "large" ? 1.3 : 1;
  return Math.round(base * factor);
}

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

/* ============================================================
   The Cat — animated SVG mascot built from the attached drawing
   ============================================================ */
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
  const { fur, cream, ink } = useCatColors();
  const reducedMotion = useReducedMotion();
  const [blink, setBlink] = useState(false);
  const [earTwitch, setEarTwitch] = useState(false);

  // Natural intermittent blinking + occasional ear twitch, unless reduced motion is requested.
  useEffect(() => {
    if (reducedMotion) {
      setBlink(false);
      setEarTwitch(false);
      return;
    }
    let blinkTimer: number;
    let earTimer: number;
    let blinkOff: number;
    let earOff: number;
    const scheduleBlink = () => {
      blinkTimer = window.setTimeout(() => {
        setBlink(true);
        blinkOff = window.setTimeout(() => {
          setBlink(false);
          scheduleBlink();
        }, 145);
      }, 2400 + Math.random() * 3800);
    };
    const scheduleTwitch = () => {
      earTimer = window.setTimeout(() => {
        setEarTwitch(true);
        earOff = window.setTimeout(() => {
          setEarTwitch(false);
          scheduleTwitch();
        }, 340);
      }, 4200 + Math.random() * 5600);
    };
    scheduleBlink();
    scheduleTwitch();
    return () => {
      clearTimeout(blinkTimer);
      clearTimeout(earTimer);
      clearTimeout(blinkOff);
      clearTimeout(earOff);
    };
  }, [reducedMotion]);

  const isThinking = mood === "thinking" || mood === "writing";
  const isWaiting = mood === "waiting";
  const isAsleep = mood === "sleepy";
  const isHappy = mood === "happy" || mood === "celebrate";

  const pupilY = isThinking ? 210 : isAsleep ? 215 : 214;
  const pupilXShift = isThinking ? 4 : 0;

  return (
    <div className={cn("flex flex-col items-center justify-center", className)}>
      <svg
        width={size}
        height={size * 0.9}
        viewBox="0 0 460 400"
        fill="none"
        role="img"
        aria-label={`${CAT_NAME} the cat — ${MOOD_LABELS[mood]}`}
        className={cn("cat-mascot overflow-visible", `cat-${mood.trim()}`, reducedMotion && "reduced-motion")}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <defs>
          <style>{`
            @keyframes cat-breathe { 0%,100%{transform:translateY(0) scaleY(1)} 50%{transform:translateY(-2px) scaleY(1.012)} }
            @keyframes cat-tail { 0%,100%{transform:rotate(0deg)} 50%{transform:rotate(7deg)} }
            @keyframes cat-tail-fast { 0%,100%{transform:rotate(-5deg)} 50%{transform:rotate(11deg)} }
            @keyframes cat-tilt { 0%,100%{transform:rotate(0deg)} 35%{transform:rotate(-5deg)} 70%{transform:rotate(3deg)} }
            @keyframes cat-bob { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-7px)} }
            @keyframes cat-ear { 0%,100%{transform:rotate(0deg)} 50%{transform:rotate(-9deg)} }
            @keyframes cat-whisker { 0%,100%{transform:rotate(0deg)} 50%{transform:rotate(3deg)} }
            @keyframes cat-spark { 0%,100%{opacity:0;transform:translateY(4px) scale(.8)} 50%{opacity:1;transform:translateY(-7px) scale(1.1)} }
            .cat-head-group { transform-origin: 248px 235px; animation: cat-breathe 3.4s ease-in-out infinite; }
            .cat-thinking .cat-head-group { animation: cat-tilt 2.4s ease-in-out infinite; }
            .cat-celebrate .cat-head-group, .cat-happy .cat-head-group { animation: cat-bob 1.1s ease-in-out infinite; }
            .cat-waiting .cat-head-group { animation: cat-tilt 4.6s ease-in-out infinite; }
            .cat-tail-group { transform-origin: 332px 340px; animation: cat-tail 3.8s ease-in-out infinite; }
            .cat-thinking .cat-tail-group { animation: cat-tail-fast 1.5s ease-in-out infinite; }
            .cat-celebrate .cat-tail-group { animation: cat-tail-fast 0.65s ease-in-out infinite; }
            .cat-ear-twitch { transform-origin: 300px 140px; animation: cat-ear .32s ease-in-out; }
            .cat-whisk-l { transform-origin: 196px 250px; animation: cat-whisker 2.8s ease-in-out infinite; }
            .cat-whisk-r { transform-origin: 300px 250px; animation: cat-whisker 2.8s ease-in-out infinite reverse; }
            .cat-sparkle { animation: cat-spark 1.5s ease-in-out infinite; }
            .cat-sparkle-2 { animation: cat-spark 1.5s ease-in-out .5s infinite; }
          `}</style>
        </defs>

        {/* Tail — always alive */}
        <g className="cat-tail-group">
          <path
            d="M312 348 C355 332 366 290 356 258 C350 238 364 222 380 232 C398 244 392 272 392 294 C392 334 366 368 328 376"
            stroke={ink}
            strokeWidth="22"
            strokeLinecap="round"
            fill="none"
          />
        </g>

        {/* Soft sitting body */}
        <g className="cat-head-group">
          <path
            d="M176 250 C162 300 158 348 176 369 C200 392 316 392 338 368 C356 346 344 288 318 250 Z"
            fill={fur}
          />
          {/* Chest black bib like the original collar/shadow */}
          <path
            d="M140 282 C152 248 188 240 214 256 C232 268 218 296 194 302 C166 310 132 302 140 282 Z"
            fill={ink}
          />
          {/* Front paws */}
          <path d="M190 366 C188 348 208 342 216 356 L218 376" fill={fur} stroke={ink} strokeWidth="2.4" />
          <path d="M274 366 C276 348 296 342 304 356 L306 376" fill={fur} stroke={ink} strokeWidth="2.4" />
          <path d="M197 366 L198 376 M207 366 L208 376" stroke={ink} strokeWidth="2" />
          <path d="M283 366 L284 376 M293 366 L294 376" stroke={ink} strokeWidth="2" />

          {/* Ears */}
          <g className={earTwitch ? "cat-ear-twitch" : undefined}>
            <path
              d="M144 248 C134 199 134 134 154 92 C174 132 198 168 220 183 C196 194 170 216 156 244 Z"
              fill={fur}
              stroke={ink}
              strokeWidth="2.5"
            />
            <path d="M150 105 C139 146 141 198 150 238" stroke={ink} strokeWidth="1.6" opacity="0.5" />
          </g>
          <path
            d="M262 182 C286 152 310 132 336 113 C350 154 352 208 346 248 C326 216 296 192 262 182 Z"
            fill={fur}
            stroke={ink}
            strokeWidth="2.5"
          />

          {/* Signature top orange hat/patch */}
          <path
            d="M216 138 C226 100 266 80 300 90 C338 101 356 134 344 162 C332 187 286 196 258 178 C234 164 209 166 216 138 Z"
            fill={fur}
            opacity="0.92"
          />

          {/* Head */}
          <path
            d="M150 230 C152 178 194 146 244 144 C296 141 344 172 348 224 C351 272 314 316 262 322 C208 328 148 292 150 230 Z"
            fill={fur}
          />

          {/* Eyes */}
          {isAsleep ? (
            <>
              <path d="M170 218 C188 230 210 230 226 218" stroke={ink} strokeWidth="3" fill="none" />
              <path d="M270 218 C288 230 310 230 328 218" stroke={ink} strokeWidth="3" fill="none" />
            </>
          ) : blink ? (
            <>
              <path d="M170 216 C188 208 210 208 226 216" stroke={ink} strokeWidth="2.5" fill="none" />
              <path d="M270 216 C288 208 310 208 328 216" stroke={ink} strokeWidth="2.5" fill="none" />
            </>
          ) : (
            <>
              <path d="M166 214 C181 197 210 194 228 216 C211 233 182 236 166 214 Z" fill={cream} />
              <path d="M268 216 C286 194 315 197 330 214 C314 236 285 233 268 216 Z" fill={cream} />
              <ellipse cx={198 + pupilXShift} cy={pupilY} rx="7.5" ry="13" fill={ink} />
              <circle cx={198 + pupilXShift} cy={pupilY - 7} r="2.5" fill={cream} />
              <ellipse cx={299 + pupilXShift} cy={pupilY} rx="7.5" ry="13" fill={ink} />
              <circle cx={299 + pupilXShift} cy={pupilY - 7} r="2.5" fill={cream} />
            </>
          )}

          {/* Nose */}
          <ellipse cx="248" cy="249" rx="16" ry="9.5" fill={ink} />

          {/* Mouth — happy vs neutral */}
          {isHappy ? (
            <>
              <path d="M224 260 C232 276 244 276 248 264 C252 276 264 276 272 260" stroke={cream} strokeWidth="2.8" fill="none" />
              <path d="M240 270 C244 280 252 280 256 270 Z" fill={cream} />
            </>
          ) : isThinking ? (
            <path d="M232 264 C240 268 254 268 264 262" stroke={ink} strokeWidth="2.5" fill="none" />
          ) : (
            <>
              <path d="M196 257 C204 268 220 268 228 258" stroke={cream} strokeWidth="2.2" fill="none" />
              <path d="M268 258 C276 268 292 268 300 257" stroke={cream} strokeWidth="2.2" fill="none" />
              <path d="M228 258 C235 270 244 272 248 262 C252 272 261 270 268 258" stroke={ink} strokeWidth="2.6" fill="none" />
            </>
          )}

          {/* Whiskers */}
          <g className="cat-whisk-l">
            <path d="M196 247 C158 236 132 220 112 205" stroke={ink} strokeWidth="2.6" />
            <path d="M190 255 C148 254 118 264 90 282" stroke={ink} strokeWidth="2.6" />
            <path d="M186 262 C152 276 130 296 116 322" stroke={ink} strokeWidth="2.6" />
            <path d="M114 194 L126 214 L112 224 M126 214 L108 214" stroke={ink} strokeWidth="2.4" />
          </g>
          <g className="cat-whisk-r">
            <path d="M300 247 C338 236 364 220 384 205" stroke={ink} strokeWidth="2.6" />
            <path d="M306 255 C348 254 378 264 406 282" stroke={ink} strokeWidth="2.6" />
            <path d="M310 262 C344 276 366 296 380 322" stroke={ink} strokeWidth="2.6" />
            <path d="M382 194 L370 214 L384 224 M370 214 L388 214" stroke={ink} strokeWidth="2.4" />
          </g>

          {/* Line details from original */}
          <path d="M285 138 C302 118 318 104 332 96" stroke={ink} strokeWidth="2.4" />
          <path d="M332 96 L338 162" stroke={ink} strokeWidth="2.4" />
        </g>

        {/* Thinking doodles / waiting sparkles */}
        {isThinking && (
          <g fill={ink}>
            <circle className="cat-sparkle" cx="386" cy="96" r="4" opacity="0.7" />
            <circle className="cat-sparkle-2" cx="408" cy="72" r="6" opacity="0.5" />
            <circle className="cat-sparkle" cx="424" cy="46" r="9" opacity="0.32" />
          </g>
        )}
        {isWaiting && (
          <g fill={fur} className="cat-sparkle">
            <path d="M98 92 L102 104 L114 108 L102 112 L98 124 L94 112 L82 108 L94 104 Z" />
          </g>
        )}
        {isHappy && (
          <g stroke={fur} strokeWidth="2.5" fill="none" className="cat-sparkle">
            <path d="M94 110 L84 96 M116 96 L112 80 M388 96 L398 82" />
          </g>
        )}
      </svg>

      {showLabel && (
        <span className="mt-1 font-mono text-[10.5px] tracking-wide text-ink3">
          {MOOD_LABELS[mood]}
        </span>
      )}
    </div>
  );
}

/* ============================================================
   Stateful Cat — reads live store state to choose its pose
   ============================================================ */
export function LiveCat({ size = 116, className }: { size?: number; className?: string }) {
  const s = useStore();
  const scaledSize = useCatScale(size);
  const reducedMotion = useReducedMotion();
  const [flashHappy, setFlashHappy] = useState(false);

  // Brief celebration when a reply completes or the user gets a correct check.
  const lastMsg = s.session?.messages[s.session?.messages.length - 1];
  useEffect(() => {
    if (reducedMotion) {
      setFlashHappy(false);
      return;
    }
    if (!s.busy && lastMsg?.role === "assistant" && lastMsg.content && !lastMsg.error) {
      setFlashHappy(true);
      const t = setTimeout(() => setFlashHappy(false), 1700);
      return () => clearTimeout(t);
    }
  }, [reducedMotion, s.busy, lastMsg?.id, lastMsg?.role, lastMsg?.content, lastMsg?.error]);

  let mood: CatMood = "idle";
  if (s.busy) mood = lastMsg?.content ? "writing" : "thinking";
  else if (flashHappy) mood = "celebrate";
  else if (s.awaiting) mood = "waiting";
  else if (s.session?.messages.length) mood = "idle";

  if (s.settings.appearance?.catEnabled === false) return null;
  return <CatMascot mood={mood} size={scaledSize} className={className} />;
}

/* ============================================================
   Compact Cat Avatar — for the sidebar / header / turn marker
   ============================================================ */
export function CatAvatar({ size = 26, mood = "idle" }: { size?: number; mood?: CatMood }) {
  const s = useStore();
  const { fur, cream, ink } = useCatColors();
  const reducedMotion = useReducedMotion();
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    if (reducedMotion) {
      setBlink(false);
      return;
    }
    let t: number;
    let off: number;
    const loop = () => {
      t = window.setTimeout(() => {
        setBlink(true);
        off = window.setTimeout(() => {
          setBlink(false);
          loop();
        }, 140);
      }, 2600 + Math.random() * 3200);
    };
    loop();
    return () => {
      clearTimeout(t);
      clearTimeout(off);
    };
  }, [reducedMotion]);

  if (s.settings.appearance?.catEnabled === false) return null;

  return (
    <svg
      width={size}
      height={size}
      viewBox="130 70 240 265"
      role="img"
      aria-label={`${CAT_NAME} the cat`}
      className={cn("cat-avatar shrink-0 overflow-visible", reducedMotion && "reduced-motion")}
    >
      <path d="M144 248 C134 199 134 134 154 92 C174 132 198 168 220 183 C196 194 170 216 156 244 Z" fill={fur} stroke={ink} strokeWidth="4" />
      <path d="M262 182 C286 152 310 132 336 113 C350 154 352 208 346 248 C326 216 296 192 262 182 Z" fill={fur} stroke={ink} strokeWidth="4" />
      <path d="M216 138 C226 100 266 80 300 90 C338 101 356 134 344 162 C332 187 286 196 258 178 C234 164 209 166 216 138 Z" fill={fur} opacity="0.9" />
      <path d="M150 230 C152 178 194 146 244 144 C296 141 344 172 348 224 C351 272 314 316 262 322 C208 328 148 292 150 230 Z" fill={fur} />
      {blink || mood === "sleepy" ? (
        <>
          <path d="M170 216 C188 208 210 208 226 216" stroke={ink} strokeWidth="4" fill="none" />
          <path d="M270 216 C288 208 310 208 328 216" stroke={ink} strokeWidth="4" fill="none" />
        </>
      ) : (
        <>
          <path d="M166 214 C181 197 210 194 228 216 C211 233 182 236 166 214 Z" fill={cream} />
          <path d="M268 216 C286 194 315 197 330 214 C314 236 285 233 268 216 Z" fill={cream} />
          <ellipse cx="198" cy="214" rx="7.5" ry="13" fill={ink} />
          <circle cx="198" cy="207" r="2.5" fill={cream} />
          <ellipse cx="299" cy="214" rx="7.5" ry="13" fill={ink} />
          <circle cx="299" cy="207" r="2.5" fill={cream} />
        </>
      )}
      <ellipse cx="248" cy="249" rx="16" ry="9.5" fill={ink} />
      <path d="M228 258 C235 270 244 272 248 262 C252 272 261 270 268 258" stroke={ink} strokeWidth="3" fill="none" />
      <path d="M196 247 C158 236 132 220 112 205 M190 255 C148 254 118 264 90 282" stroke={ink} strokeWidth="3" />
      <path d="M300 247 C338 236 364 220 384 205 M306 255 C348 254 378 264 406 282" stroke={ink} strokeWidth="3" />
    </svg>
  );
}
