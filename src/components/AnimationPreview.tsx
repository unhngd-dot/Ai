import { useState } from "react";
import { CatMascot } from "./CatMascot";

const MOTIONS = [
  {
    title: "Calm idle",
    caption: "A soft hover and settle",
    mood: "idle" as const,
    animation: "motion-demo-idle",
  },
  {
    title: "Curious thinking",
    caption: "A small lean with drifting thoughts",
    mood: "thinking" as const,
    animation: "motion-demo-think",
  },
  {
    title: "Gadget reveal",
    caption: "A bright, springy pop into view",
    mood: "waiting" as const,
    animation: "motion-demo-reveal",
  },
  {
    title: "Happy answer",
    caption: "A quick bounce when an idea clicks",
    mood: "celebrate" as const,
    animation: "motion-demo-happy",
  },
];

export default function AnimationPreview() {
  const [replay, setReplay] = useState(0);

  return (
    <main className="grain min-h-full overflow-y-auto bg-desk px-5 py-8 text-ink sm:px-8 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="smallcaps text-accent">Local animation demo</p>
            <h1 className="display mt-2 text-3xl sm:text-4xl">A livelier little companion</h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink2">
              Motion direction only: Miko’s current artwork and the rest of the app are unchanged. These loops explore
              a playful, expressive feel before any character redesign.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="focus-ring rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink2 hover:text-ink"
              onClick={() => setReplay((value) => value + 1)}
            >
              Replay
            </button>
            <button
              type="button"
              className="focus-ring rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink2 hover:text-ink"
              onClick={() => {
                window.location.href = window.location.pathname;
              }}
            >
              Back to app
            </button>
          </div>
        </header>

        <section key={replay} aria-label="Animation concepts" className="grid gap-4 sm:grid-cols-2">
          {MOTIONS.map((motion, index) => (
            <article key={motion.title} className="sheet overflow-hidden rounded-2xl border border-line">
              <div className="motion-demo-stage relative flex h-56 items-center justify-center overflow-hidden">
                <div className={`motion-demo-orbit ${motion.animation}`} aria-hidden="true">
                  <span className="motion-demo-spark motion-demo-spark-one">✦</span>
                  <span className="motion-demo-spark motion-demo-spark-two">✧</span>
                  <span className="motion-demo-dot motion-demo-dot-one" />
                  <span className="motion-demo-dot motion-demo-dot-two" />
                  <CatMascot mood={motion.mood} size={index === 2 ? 156 : 148} />
                </div>
              </div>
              <div className="px-4 pb-4 pt-3">
                <h2 className="display text-lg">{motion.title}</h2>
                <p className="mt-1 text-[13px] text-ink2">{motion.caption}</p>
              </div>
            </article>
          ))}
        </section>

        <p className="mt-6 text-center font-mono text-[11px] tracking-wide text-ink3">
          Preview only · nothing has been committed or pushed
        </p>
      </div>
    </main>
  );
}
