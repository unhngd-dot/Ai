import { useEffect, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, Check, ChevronRight, CircleHelp, Hand, Lightbulb, Maximize2, Moon, Pause, PencilLine, Play, RotateCcw, Sparkles, VolumeX, Wind } from "lucide-react";
import DoraemonStage, { LOOP_SECONDS, type DoraemonMood, type DoraemonView } from "../components/doraemon/DoraemonCanvas";
import "./doraemon-demo.css";

const moods = [
  { id: "idle", label: "Just being Doraemon", short: "Idle", icon: Wind, description: "A little breath. A curious glance. Always right here with you.", detail: "Gentle breathing · natural blinking · soft bell sway", bubble: "Hey, what shall we learn today?", context: "Your everyday study companion", number: "01" },
  { id: "thinking", label: "Let me think…", short: "Thinking", icon: Lightbulb, description: "Big questions call for a little head tilt and a moment of wonder.", detail: "Head tilt · upward gaze · hand-to-cheek gesture", bubble: "Hmm… I have an idea!", context: "While working through your question", number: "02" },
  { id: "writing", label: "Making it make sense", short: "Writing", icon: PencilLine, description: "Turning a tricky thought into something that finally clicks.", detail: "Pencil strokes · focused gaze · articulated arm", bubble: "Let’s work through it together.", context: "While putting an answer together", number: "03" },
  { id: "waiting", label: "Your turn, friend", short: "Waiting", icon: Hand, description: "An encouraging little wave. Take your time, there’s no rush.", detail: "Friendly wave · inquisitive tilt · eye movement", bubble: "You’ve got this. What do you think?", context: "When it’s your turn to answer", number: "04" },
  { id: "celebrate", label: "You did it!", short: "Celebrate", icon: Sparkles, description: "A Take-copter, a little lift, and a very well-earned celebration.", detail: "Take-copter flight · happy eyes · orbiting stars", bubble: "I knew you could do it!", context: "For those little lightbulb moments", number: "05" },
  { id: "sleepy", label: "A well-earned rest", short: "Sleepy", icon: Moon, description: "Even a robot cat needs a quiet moment between adventures.", detail: "Sleepy head nod · closed eyes · slow breathing", bubble: "Just resting my eyes…", context: "A quiet companion during a break", number: "06" },
] as const;

export default function DoraemonDemo() {
  const [mood, setMood] = useState<DoraemonMood>("idle");
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [speed, setSpeed] = useState(1);
  const [view, setView] = useState<DoraemonView>("three-quarter");
  const [replay, setReplay] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [showNotes, setShowNotes] = useState(false);
  const [fullStage, setFullStage] = useState(false);
  const active = moods.find(item => item.id === mood)!;
  const Icon = active.icon;

  useEffect(() => {
    const title = document.title;
    document.title = "Meet Doraemon · Motion study";
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => { if (query.matches) setPlaying(false); };
    query.addEventListener("change", change);
    return () => { document.title = title; query.removeEventListener("change", change); };
  }, []);
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setFullStage(false); setShowNotes(false); }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);
  function selectMood(next: DoraemonMood) {
    setMood(next);
    setElapsed(0);
    setReplay(value => value + 1);
  }
  function nextMood() {
    const index = moods.findIndex(item => item.id === mood);
    selectMood(moods[(index + 1) % moods.length].id);
  }

  return <div className={`dora-demo ${fullStage ? "is-expanded" : ""}`}>
    <header className="dora-header">
      <a className="dora-wordmark" href="?app" title="Back to the study room"><span className="dora-brand-bell"><span /></span>Doraemon<span className="dora-wordmark-dot">.</span></a>
      <span className="dora-header-divider" />
      <span className="dora-header-label">A new kind of companion</span>
      <div className="dora-header-right"><a href="?demo=doraemon-app" className="dora-try-app">Try him in the app <ArrowRight size={13} /></a><span className="dora-draft"><span /> Motion study 01</span><button className="dora-icon-button" aria-label="About this demo" aria-expanded={showNotes} onClick={() => setShowNotes(value => !value)}><CircleHelp size={19} /></button></div>
    </header>

    <main className="dora-main">
      <section className="dora-intro">
        <div><p className="dora-eyebrow"><span /> THE NEXT CHAPTER</p><h1>A familiar face.<br className="dora-mobile-break" /> A little more <span>life.</span><svg viewBox="0 0 36 36" aria-hidden="true"><path d="M18 2v10M18 24v10M2 18h10M24 18h10M6 6l7 7M23 23l7 7M6 30l7-7M23 13l7-7" /></svg></h1><p className="dora-intro-copy">Meet Doraemon, drawn faithfully in his classic blue-cat form. Same big heart, now with a little living motion.</p></div>
        <div className="dora-preview-note"><span className="dora-note-icon"><Check size={15} /></span><div>A little motion magic.<br /><span>Explore every expression.</span></div></div>
      </section>

      <div className="dora-workspace">
        <section className="dora-stage" aria-label="Doraemon animation preview">
          <div className="dora-stage-top"><span className="dora-live"><span /> LIVE PREVIEW</span><button className="dora-icon-button" onClick={() => setFullStage(value => !value)} aria-label={fullStage ? "Exit expanded preview" : "Expand preview"} aria-pressed={fullStage}><Maximize2 size={17} /></button></div>
          <div className="dora-orbit dora-orbit-one" /><div className="dora-orbit dora-orbit-two" />
          <span className="dora-stage-spark dora-spark-one">✦</span><span className="dora-stage-spark dora-spark-two">✧</span><span className="dora-stage-spark dora-spark-three">＋</span>
          <div className="dora-bubble" key={mood}><span className="dora-bubble-dot" />{active.bubble}</div>
          <DoraemonStage controls={{ mood, playing, speed, view, replay }} onProgress={setElapsed} />
          <div className="dora-stage-caption"><span className="dora-caption-pill"><Icon size={13} /> {active.short}</span><span>Every little movement, full of personality.</span></div>
          <div className="dora-stage-bottom"><span><Hand size={14} /> Drag to look around</span><div className="dora-view-toggle" aria-label="Camera angle"><button className={view === "front" ? "selected" : ""} aria-pressed={view === "front"} onClick={() => setView("front")}>Front</button><button className={view === "three-quarter" ? "selected" : ""} aria-pressed={view === "three-quarter"} onClick={() => setView("three-quarter")}>¾ view</button></div></div>
        </section>

      <section className="dora-playback" aria-label="Playback controls">
        <button className="dora-play" onClick={() => setPlaying(value => !value)} aria-label={playing ? "Pause animation" : "Play animation"}>{playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button>
        <button className="dora-icon-button dora-replay" onClick={() => { setReplay(value => value + 1); setElapsed(0); }} aria-label="Replay animation"><RotateCcw size={17} /></button>
        <div className="dora-track"><div className="dora-track-label"><span>{active.short} <span className="dora-track-loop">/ motion loop</span></span><span>{(elapsed % LOOP_SECONDS).toFixed(1)} <span>/ {LOOP_SECONDS.toFixed(1)} s</span></span></div><div className="dora-track-line" role="progressbar" aria-label="Animation cycle" aria-valuemin={0} aria-valuemax={LOOP_SECONDS} aria-valuenow={Number((elapsed % LOOP_SECONDS).toFixed(1))}><span style={{ width: `${elapsed % LOOP_SECONDS / LOOP_SECONDS * 100}%` }} /></div></div>
        <label className="dora-speed"><span>Speed</span><select aria-label="Playback speed" value={speed} onChange={event => setSpeed(Number(event.target.value))}><option value={0.5}>0.5×</option><option value={1}>1×</option><option value={1.5}>1.5×</option></select></label>
        <div className="dora-silent" title="This animation demo has no audio"><VolumeX size={16} /><span>Sound off</span></div>
      </section>

        <aside className="dora-motion-panel">
          <div className="dora-panel-heading"><div><p className="dora-eyebrow">THE PERSONALITY</p><h2>Little motions.<br />Big feelings.</h2></div><span className="dora-count">06</span></div>
          <p className="dora-panel-copy">He’s not just an icon anymore.<br />Pick a moment. See him come alive.</p>
          <div className="dora-mood-list" aria-label="Animation states">
            {moods.map(item => { const MoodIcon = item.icon; return <button className={`dora-mood ${mood === item.id ? "active" : ""}`} key={item.id} onClick={() => selectMood(item.id)} aria-pressed={mood === item.id}><span className="dora-mood-icon"><MoodIcon size={18} strokeWidth={1.65} /></span><span className="dora-mood-name">{item.short}<small>{item.label}</small></span><span className="dora-mood-indicator">{mood === item.id ? <span className={`dora-equalizer ${playing ? "running" : ""}`}><i /><i /><i /></span> : <ChevronRight size={15} />}</span></button>; })}
          </div>
          <div className="dora-panel-foot"><span /> One friend. A whole range of feelings.</div>
        </aside>
      </div>



      <section className="dora-detail" aria-live="polite"><div className="dora-detail-number">{active.number}<span>/ 06</span></div><div className="dora-detail-copy"><p className="dora-eyebrow">{active.context}</p><h3>{active.label}</h3><p>{active.description}</p><span className="dora-detail-spec">{active.detail}</span></div><button className="dora-next" onClick={nextMood}>Next moment <ArrowRight size={17} /></button></section>
      <footer className="dora-footer"><span>MADE OF CURIOSITY. AND A LITTLE FUTURE MAGIC.</span><span><span className="dora-footer-dot" /> Animation concept · app preview available</span></footer>
    </main>
    {showNotes && <div className="dora-modal-backdrop" onClick={() => setShowNotes(false)}><section className="dora-notes" role="dialog" aria-modal="true" aria-label="About this motion study" onClick={event => event.stopPropagation()}><p className="dora-eyebrow">BEHIND THE LITTLE MAGIC</p><h2>A character, not a reskin.</h2><p>This is a faithful, hand-drawn-style rendition of Doraemon in his classic blue-cat form, not an official anime asset. It explores how his familiar design and personality could feel in your study app.</p><p>Six animated expressions, subtle breathing and reactions, draggable turn angles, and no downloaded character models. Reduced-motion preferences pause playback by default.</p><p>This is the same character used in the live study app. The separate sample preview stays offline and never changes your real workspace.</p><a href="?demo=doraemon-app"><ArrowRight size={16} /> Try Doraemon in the app</a><a href="?app"><ArrowLeft size={16} /> Open the study room</a><button onClick={() => setShowNotes(false)} autoFocus>Back to Doraemon <ArrowDown size={15} /></button></section></div>}
  </div>;
}
