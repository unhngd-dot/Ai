import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import type { DoraemonMood } from "@/lib/types";
import { cn } from "@/lib/cn";

/** Squash-and-stretch pet bounce, played via Web Animations API so every
 *  touch restarts it cleanly — even mid-bounce (the old CSS-class trigger
 *  froze at its final frame when clicked rapidly). */
const PET_BOUNCE_KEYFRAMES: Keyframe[] = [
  { transform: "translateY(0px) scale(1, 1)" },
  { transform: "translateY(2px) scale(1.07, 0.9)", offset: 0.18 },
  { transform: "translateY(-7px) scale(0.96, 1.06)", offset: 0.38 },
  { transform: "translateY(1px) scale(1.03, 0.97)", offset: 0.56 },
  { transform: "translateY(-2px) scale(0.99, 1.01)", offset: 0.74 },
  { transform: "translateY(0px) scale(1, 1)" },
];

export interface DoraemonCharacterProps {
  mood?: DoraemonMood;
  size?: number;
  avatarOnly?: boolean;
  trackCursor?: boolean;
  typingFocus?: boolean;
  interactive?: boolean;
  onPet?: () => void;
  className?: string;
}

export function DoraemonCharacter({
  mood = "sitting",
  size = 200,
  avatarOnly = false,
  trackCursor = false,
  typingFocus = false,
  interactive = false,
  onPet,
  className,
}: DoraemonCharacterProps) {
  const uidPrefix = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement>(null);

  const [petPhase, setPetPhase] = useState<"off" | "on" | "leaving">("off");
  const [petTick, setPetTick] = useState(0);
  const petTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const petAnimRef = useRef<Animation | null>(null);
  const rigWrapRef = useRef<HTMLDivElement>(null);
  const petted = petPhase !== "off";
  const pupilRef = useRef<SVGGElement>(null);
  const mouseRef = useRef({ x: 0, y: 0, active: false });
  const pupilPosRef = useRef({ x: 0, y: 0 });

  const effectiveMood: DoraemonMood = petted ? "celebrate" : mood;

  // Latest props for the rAF pupil loop (read without re-renders)
  const liveRef = useRef({ mood: effectiveMood, typingFocus, trackCursor });
  liveRef.current = { mood: effectiveMood, typingFocus, trackCursor };

  // Clear pending pet timers/animation on unmount
  useEffect(
    () => () => {
      petTimersRef.current.forEach(clearTimeout);
      petAnimRef.current?.cancel();
    },
    [],
  );

  // Natural gaze: pointer input + one rAF loop that lerps the pupil group
  // toward its target (cursor, typing, thinking, writing) and writes the
  // transform straight to the DOM — no per-frame React state, no jitter.
  useEffect(() => {
    if (avatarOnly) return;
    const onPointerMove = (e: PointerEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height * 0.34;
      mouseRef.current = {
        x: Math.max(-1, Math.min(1, (e.clientX - cx) / 280)),
        y: Math.max(-1, Math.min(1, (e.clientY - cy) / 240)),
        active: true,
      };
    };
    if (liveRef.current.trackCursor) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
    }
    let raf = 0;
    const step = () => {
      raf = requestAnimationFrame(step);
      const live = liveRef.current;
      const t = performance.now() / 1000;
      let tx = live.trackCursor && mouseRef.current.active ? mouseRef.current.x * 3.4 : 0;
      let ty = live.trackCursor && mouseRef.current.active ? mouseRef.current.y * 2.8 : 0;
      if (live.typingFocus) {
        tx = Math.sin(t * 2.8) * 1.8;
        ty = 3.4;
      } else if (live.mood === "thinking") {
        tx = -3.4;
        ty = -4.6;
      } else if (live.mood === "writing") {
        tx = Math.sin(t * 4.2) * 3.4;
        ty = 3.8;
      } else if (live.mood === "waving") {
        tx = 0;
        ty = -0.6;
      }
      const pos = pupilPosRef.current;
      pos.x += (tx - pos.x) * 0.13;
      pos.y += (ty - pos.y) * 0.13;
      pupilRef.current?.setAttribute(
        "transform",
        `translate(${pos.x.toFixed(2)} ${pos.y.toFixed(2)})`,
      );
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, [avatarOnly]);

  const handleClick = () => {
    if (!interactive) return;
    onPet?.();
    setPetTick((t) => t + 1);
    setPetPhase("on");
    // Restart the bounce on EVERY touch (rapid pets keep him jiggling
    // happily instead of freezing on the finished final frame).
    const wrap = rigWrapRef.current;
    if (wrap && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      petAnimRef.current?.cancel();
      petAnimRef.current = wrap.animate(PET_BOUNCE_KEYFRAMES, {
        duration: 950,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "backwards",
      });
    }
    // Celebrate until 1.15s after the LAST touch, then fade the arm out
    // (280ms) before dropping the mood — no instant snap-back.
    petTimersRef.current.forEach(clearTimeout);
    petTimersRef.current = [
      setTimeout(() => setPetPhase("leaving"), 1150),
      setTimeout(() => setPetPhase("off"), 1480),
    ];
  };

  const ink = "#141c24";
  const doraBlue = "#009ee6";
  const doraRed = "#e60012";
  const noseGradId = `dora-nose-${uidPrefix}`;
  const bellGradId = `dora-bell-${uidPrefix}`;

  /* ============================================================================
     COMPACT STATIC AVATAR HEADSHOT (Fixed 30-32px emblem on chat message rows)
     ============================================================================ */
  if (avatarOnly) {
    return (
      <div
        className={cn("inline-flex shrink-0 select-none items-center justify-center", className)}
        style={{ width: size, height: size }}
      >
        <svg viewBox="0 0 220 220" width={size} height={size} role="img" aria-label="Doraemon">
          <defs>
            <radialGradient id={noseGradId} cx="36%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#ff6673" />
              <stop offset="48%" stopColor={doraRed} />
              <stop offset="100%" stopColor="#b5000e" />
            </radialGradient>
            <linearGradient id={bellGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffe45e" />
              <stop offset="100%" stopColor="#e5a400" />
            </linearGradient>
          </defs>

          <circle cx="110" cy="110" r="104" fill="#eaf6fe" stroke="#bfe3fb" strokeWidth="3" />
          <ellipse cx="110" cy="112" rx="86" ry="81" fill={doraBlue} stroke={ink} strokeWidth="5" />
          <ellipse cx="110" cy="129" rx="73" ry="62" fill="#ffffff" stroke={ink} strokeWidth="4.5" />
          <ellipse cx="89" cy="81" rx="20.5" ry="26.5" fill="#ffffff" stroke={ink} strokeWidth="4.5" />
          <ellipse cx="131" cy="81" rx="20.5" ry="26.5" fill="#ffffff" stroke={ink} strokeWidth="4.5" />

          <ellipse cx={95} cy={84} rx="7.8" ry="11.5" fill={ink} />
          <ellipse cx={125} cy={84} rx="7.8" ry="11.5" fill={ink} />
          <circle cx={93} cy={80} r="3.2" fill="#ffffff" />
          <circle cx={123} cy={80} r="3.2" fill="#ffffff" />

          <circle cx="110" cy="107" r="13.5" fill={`url(#${noseGradId})`} stroke={ink} strokeWidth="4.5" />
          <circle cx="105.5" cy="102.5" r="4.2" fill="#ffffff" />

          <g stroke={ink} strokeWidth="4" strokeLinecap="round">
            <line x1="42" y1="108" x2="76" y2="116" />
            <line x1="38" y1="126" x2="75" y2="127" />
            <line x1="43" y1="144" x2="77" y2="138" />
            <line x1="178" y1="108" x2="144" y2="116" />
            <line x1="182" y1="126" x2="145" y2="127" />
            <line x1="177" y1="144" x2="143" y2="138" />
          </g>

          <line x1="110" y1="120.5" x2="110" y2="154" stroke={ink} strokeWidth="4.4" strokeLinecap="round" />
          <path d="M 64 138 Q 110 178 156 138" fill="none" stroke={ink} strokeWidth="4.6" strokeLinecap="round" />
          <path d="M 54 182 Q 110 202 166 182" fill="none" stroke={doraRed} strokeWidth="13" strokeLinecap="round" />
          <circle cx="110" cy="195" r="15" fill={`url(#${bellGradId})`} stroke={ink} strokeWidth="4" />
          <line x1="96" y1="192" x2="124" y2="192" stroke={ink} strokeWidth="3.2" />
          <circle cx="110" cy="199" r="3.2" fill={ink} />
          <line x1="110" y1="202" x2="110" y2="209" stroke={ink} strokeWidth="3" />
        </svg>
      </div>
    );
  }

  /* ============================================================================
     UNIFIED CLASSIC SITTING DORAEMON RIG (Used Everywhere — Opening, Home & Chat!)
     100% faithful to Reference Images 1 & 2, with plump symmetrical waving/thinking/
     writing arms and round white spherical Petan-hands.
     ============================================================================ */
  const headTiltDeg =
    effectiveMood === "sleepy"
      ? 10.5
      : effectiveMood === "thinking"
      ? 4
      : effectiveMood === "writing"
      ? 9
      : effectiveMood === "celebrate"
      ? 5
      : effectiveMood === "waving"
      ? 6
      : 7;
  const bobDuration =
    effectiveMood === "sleepy"
      ? "3.6s"
      : effectiveMood === "thinking"
      ? "2.6s"
      : effectiveMood === "writing"
      ? "2s"
      : effectiveMood === "celebrate" || effectiveMood === "waving"
      ? "1.15s"
      : "3.8s";

  const hasActiveLeftArm =
    effectiveMood === "waving" ||
    effectiveMood === "celebrate" ||
    effectiveMood === "thinking" ||
    effectiveMood === "writing";

  const isSeatedOpenLaugh = effectiveMood === "celebrate";

  return (
    <div
      ref={containerRef}
      onClick={handleClick}
      role={interactive ? "button" : "img"}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleClick();
              }
            }
          : undefined
      }
      aria-label="Doraemon"
      className={cn(
        "relative inline-flex select-none items-center justify-center",
        interactive && "cursor-pointer",
        `dora-mood-${effectiveMood}`,
        className
      )}
      style={{ width: size, height: Math.round(size * 1.06) }}
    >
      <div ref={rigWrapRef} className="dora-rig-wrap h-full w-full">
      <svg viewBox="0 0 300 325" width="100%" height="100%" className="overflow-visible">
        <defs>
          <radialGradient id={noseGradId} cx="36%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#ff6e7a" />
            <stop offset="45%" stopColor={doraRed} />
            <stop offset="100%" stopColor="#b3000e" />
          </radialGradient>
          <linearGradient id={bellGradId} x1="0.15" y1="0" x2="0.85" y2="1">
            <stop offset="0%" stopColor="#ffe566" />
            <stop offset="55%" stopColor="#f4be18" />
            <stop offset="100%" stopColor="#d99a00" />
          </linearGradient>
        </defs>

        {/* Soft Ground Shadow */}
        <path
          d="M 24 276 C 48 268, 92 270, 112 286 C 122 308, 178 316, 198 292 C 216 276, 256 286, 268 278 C 266 290, 232 294, 212 290 C 188 320, 118 322, 102 292 C 74 282, 26 286, 24 276 Z"
          fill="rgba(120, 138, 110, 0.20)"
        />

        <g className="dora-breathe">
          {/* 1. Cute Red Tail Peek behind right hip */}
          <path
            d="M 213 246 Q 223 245 229 249 L 230 264 Q 222 266 213 263 Z"
            fill={doraRed}
            stroke={ink}
            strokeWidth="3.5"
            strokeLinejoin="round"
          />

          {/* 2. Propped Right-Side Round White Ball Hand */}
          <circle cx="246" cy="266" r="21" fill="#ffffff" stroke={ink} strokeWidth="3.6" />

          {/* 3. Continuous Blue Seated Body, Seated Legs & Propped Right Arm */}
          <path
            d={
              hasActiveLeftArm
                ? `M 84 164
                   L 82 212
                   C 68 211, 57 213, 52 218
                   L 58 262
                   C 78 261, 98 266, 114 278
                   L 180 298
                   C 206 282, 218 262, 218 240
                   L 227 254
                   Q 242 262 256 252
                   C 256 230, 247 204, 229 190
                   L 225 178 Z`
                : `M 88 156
                   C 68 168, 65 192, 73 210
                   C 64 210, 56 213, 52 218
                   L 58 262
                   C 78 261, 98 266, 114 278
                   L 180 298
                   C 206 282, 218 262, 218 240
                   L 227 254
                   Q 242 262 256 252
                   C 256 230, 247 204, 229 190
                   L 225 178 Z`
            }
            fill={doraBlue}
            stroke={ink}
            strokeWidth="3.6"
            strokeLinejoin="round"
          />

          {!hasActiveLeftArm && (
            <path
              d="M 87 176 C 79 189, 77 202, 78 214"
              fill="none"
              stroke={ink}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          )}
          <path
            d="M 210 218 C 213 234, 219 246, 227 254"
            fill="none"
            stroke={ink}
            strokeWidth="3.6"
            strokeLinecap="round"
          />
          <path
            d="M 173 250 Q 182 252 187 255"
            fill="none"
            stroke={ink}
            strokeWidth="3.5"
            strokeLinecap="round"
          />

          {/* 4. Plump Full-Thickness Seated Waving Arm (33px wide sleeve + r=22.5 White Ball Hand) */}
          {(effectiveMood === "waving" || effectiveMood === "celebrate") && (
            <g className={petPhase === "leaving" && mood !== "celebrate" && mood !== "waving" ? "dora-arm-out" : "dora-arm-in"} style={{ transformOrigin: "84px 188px" }}>
            <g className="dora-wave-arm" style={{ transformOrigin: "84px 188px" }}>
              <path
                d="M 102 164 L 86 164 C 70 152, 57 140, 46 129 L 23 154 C 40 174, 61 194, 83 210 L 102 210 Z"
                fill={doraBlue}
              />
              <path
                d="M 86 164 C 70 152, 57 140, 46 129 M 23 154 C 40 174, 61 194, 83 210"
                fill="none"
                stroke={ink}
                strokeWidth="3.6"
                strokeLinecap="round"
              />
              <circle cx="33" cy="139" r="22.5" fill="#ffffff" stroke={ink} strokeWidth="3.6" />
            </g>
            </g>
          )}

          {/* 5. White Belly & Tilted 4D Pocket */}
          <ellipse
            cx="134"
            cy="226"
            rx="49"
            ry="37"
            transform="rotate(13 134 226)"
            fill="#ffffff"
            stroke={ink}
            strokeWidth="3.5"
          />
          <path
            d="M 94 212 C 118 225, 146 233, 171 236 C 166 257, 110 256, 94 212 Z"
            fill="#ffffff"
            stroke={ink}
            strokeWidth="3.4"
            strokeLinejoin="round"
          />

          {/* 6. Two Iconic Plump Seated White Oval Feet in Foreground */}
          <ellipse
            cx="48"
            cy="244"
            rx="32"
            ry="45"
            transform="rotate(-19 48 244)"
            fill="#ffffff"
            stroke={ink}
            strokeWidth="3.6"
          />
          <ellipse
            cx="144"
            cy="272"
            rx="36"
            ry="44"
            transform="rotate(-5 144 272)"
            fill="#ffffff"
            stroke={ink}
            strokeWidth="3.6"
          />

          {/* 7. Smooth Red Collar hugging neck curve */}
          <path
            d="M 85 162 C 118 189, 178 204, 229 194 C 232 197, 231 203, 226 205 C 174 214, 113 197, 82 170 C 81 167, 82 163, 85 162 Z"
            fill={doraRed}
            stroke={ink}
            strokeWidth="3.5"
            strokeLinejoin="round"
          />

          {/* 8. Head Group */}
          <g
            className="dora-head-tilt"
            style={{
              transformOrigin: "162px 180px",
              transform: `rotate(${headTiltDeg}deg) translate(4px, 0px)`,
            }}
          >
          <g
            className="dora-head-bob"
            style={{ transformOrigin: "162px 180px", "--bob-dur": bobDuration } as CSSProperties}
          >
            <ellipse cx="160" cy="102" rx="100" ry="94" fill={doraBlue} stroke={ink} strokeWidth="3.8" />
            <ellipse cx="156" cy="120" rx="86" ry="71" fill="#ffffff" stroke={ink} strokeWidth="3.5" />

            <ellipse cx="133" cy="64" rx="23" ry="30.5" fill="#ffffff" stroke={ink} strokeWidth="3.5" />
            <ellipse cx="179" cy="64" rx="23" ry="30.5" fill="#ffffff" stroke={ink} strokeWidth="3.5" />

            {effectiveMood === "sleepy" ? (
              <g fill="none" stroke={ink} strokeWidth="3.8" strokeLinecap="round">
                <path d="M 119 68 Q 133 80 147 68" />
                <path d="M 165 68 Q 179 80 193 68" />
              </g>
            ) : effectiveMood === "celebrate" ? (
              /* Classic Joyful Fujiko Curved Smile-Eyes (⌒ ⌒) from Reference Artwork! */
              <g fill="none" stroke={ink} strokeWidth="3.8" strokeLinecap="round">
                <path d="M 121 70 Q 134 55 146 69" />
                <path d="M 167 69 Q 179 55 191 70" />
              </g>
            ) : (
              <g ref={pupilRef}>
                <g className="dora-blink">
                  <ellipse cx={141} cy={69} rx="8.4" ry="12.4" fill={ink} />
                  <ellipse cx={172} cy={69} rx="8.4" ry="12.4" fill={ink} />
                  <ellipse cx={139.5} cy={67.5} rx="3.1" ry="4.9" fill="#ffffff" />
                  <ellipse cx={170.5} cy={67.5} rx="3.1" ry="4.9" fill="#ffffff" />
                </g>
              </g>
            )}

            <circle cx="155" cy="92" r="15.2" fill={`url(#${noseGradId})`} stroke={ink} strokeWidth="3.6" />
            <circle cx="151" cy="88" r="4.7" fill="#ffffff" />

            <g stroke={ink} strokeWidth="3.2" strokeLinecap="round">
              <line x1="68" y1="78" x2="112" y2="97" />
              <line x1="62" y1="100" x2="108" y2="109" />
              <line x1="65" y1="122" x2="109" y2="121" />

              <line x1="194" y1="102" x2="243" y2="94" />
              <line x1="195" y1="114" x2="246" y2="115" />
              <line x1="193" y1="126" x2="241" y2="136" />
            </g>

            {isSeatedOpenLaugh ? (
              <g>
                <line x1="155" y1="107.5" x2="154" y2="126" stroke={ink} strokeWidth="3.5" strokeLinecap="round" />
                <clipPath id={`seated-laugh-${uidPrefix}`}>
                  <path d="M 88 132 Q 155 122 222 132 C 212 168, 185 180, 155 180 C 125 180, 98 168, 88 132 Z" />
                </clipPath>
                <path
                  d="M 88 132 Q 155 122 222 132 C 212 168, 185 180, 155 180 C 125 180, 98 168, 88 132 Z"
                  fill={doraRed}
                  stroke={ink}
                  strokeWidth="3.6"
                  strokeLinejoin="round"
                />
                <g clipPath={`url(#seated-laugh-${uidPrefix})`}>
                  <path
                    d="M 118 182 C 118 159, 147 157, 155 167 C 163 157, 192 159, 192 182 Z"
                    fill="#f58220"
                    stroke={ink}
                    strokeWidth="3.2"
                  />
                </g>
              </g>
            ) : effectiveMood === "thinking" ? (
              <g fill="none" stroke={ink} strokeWidth="3.5" strokeLinecap="round">
                <line x1="154" y1="107.5" x2="149" y2="152" />
                <path d="M 114 146 C 136 164, 178 164, 206 140" />
              </g>
            ) : (
              <g fill="none" stroke={ink} strokeWidth="3.6" strokeLinecap="round">
                <line x1="154" y1="107.5" x2="145" y2="157" />
                <path d="M 79 115 C 88 164, 194 175, 231 126" />
                <path d="M 77 123 C 75 105, 92 101, 99 113" strokeWidth="3.4" />
                <path d="M 233 118 C 231 128, 225 136, 219 142" strokeWidth="3.4" />
              </g>
            )}

            {effectiveMood === "sleepy" && (
              <g fill={doraBlue} fontWeight="800" fontFamily="sans-serif">
                <text className="dora-zzz" x="234" y={52} fontSize="15" opacity="0.8">
                  z
                </text>
                <text className="dora-zzz dora-zzz-late" x="250" y={34} fontSize="20" opacity="0.6">
                  Z
                </text>
              </g>
            )}
          </g>
          </g>

          {/* 9. Golden Bell */}
          <g transform="translate(122, 208)">
          <g className="dora-bell-swing" style={{ transformBox: "fill-box", transformOrigin: "50% 0%" }}>
            <circle cx="0" cy="0" r="18" fill={`url(#${bellGradId})`} stroke={ink} strokeWidth="3.6" />
            <path d="M -16.5 -4 Q 0 -1 16.5 -4" fill="none" stroke={ink} strokeWidth="2.8" />
            <path d="M -17 1 Q 0 4 17 1" fill="none" stroke={ink} strokeWidth="2.8" />
            <ellipse cx="-1" cy="7.5" rx="4.2" ry="3.2" fill={ink} />
            <line x1="-1" y1="10.5" x2="-2" y2="17.5" stroke={ink} strokeWidth="2.8" />
          </g>
          </g>

          {/* 10. Foreground Plump Seated Thinking Arm */}
          {effectiveMood === "thinking" && (
            <g className="dora-arm-in" style={{ transformOrigin: "80px 200px" }}>
            <g className="dora-think-bob">
              <path
                d="M 80 202
                   C 56 190, 54 160, 76 140
                   L 98 158
                   C 86 170, 84 186, 88 200 Z"
                fill={doraBlue}
                stroke={ink}
                strokeWidth="3.6"
                strokeLinejoin="round"
              />
              <circle cx="90" cy="143" r="21" fill="#ffffff" stroke={ink} strokeWidth="3.6" />
            </g>
            </g>
          )}

          {/* 11. Foreground Plump Seated Writing Arm */}
          {effectiveMood === "writing" && (
            <g className="dora-arm-in" style={{ transformOrigin: "82px 205px" }}>
            <g className="dora-write-scrub">
              <path
                d="M 82 170
                   C 62 182, 58 204, 72 222
                   L 94 206
                   C 86 196, 86 184, 92 176 Z"
                fill={doraBlue}
                stroke={ink}
                strokeWidth="3.6"
                strokeLinejoin="round"
              />
              <circle cx="82" cy="215" r="20.5" fill="#ffffff" stroke={ink} strokeWidth="3.6" />
              <g transform="translate(88, 222) rotate(52)">
                <rect x="-22" y="-4" width="40" height="8" rx="2" fill="#fbbf24" stroke={ink} strokeWidth="2.8" />
                <rect x="-28" y="-4" width="7" height="8" rx="1.8" fill="#f472b6" stroke={ink} strokeWidth="2.8" />
                <polygon points="18,-4 28,0 18,4" fill="#fde68a" stroke={ink} strokeWidth="2.8" strokeLinejoin="round" />
                <polygon points="24,-1.8 28,0 24,1.8" fill={ink} />
              </g>
            </g>
            </g>
          )}
        </g>
      </svg>
      </div>
      {petted && (
        <div
          key={petTick}
          aria-hidden
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          <span className="dora-bell-ring" style={{ left: "40.7%", top: "64%" }} />
          <span className="dora-bell-ring dora-bell-ring-late" style={{ left: "40.7%", top: "64%" }} />
          {[
            { left: "15%", top: "3%", size: 22, delay: "0s", fill: "#f5b800" },
            { left: "77%", top: "-1%", size: 16, delay: "0.12s", fill: "#38bdf8" },
            { left: "87%", top: "21%", size: 13, delay: "0.24s", fill: "#f5b800" },
          ].map((sp, i) => (
            <svg
              key={i}
              className="dora-sparkle"
              viewBox="0 0 24 24"
              width={sp.size}
              height={sp.size}
              style={{ left: sp.left, top: sp.top, animationDelay: sp.delay }}
            >
              <path
                d="M12 1.5 L14.6 9.4 L22.5 12 L14.6 14.6 L12 22.5 L9.4 14.6 L1.5 12 L9.4 9.4 Z"
                fill={sp.fill}
              />
            </svg>
          ))}
        </div>
      )}
    </div>
  );
}
