import { useEffect, type ReactNode } from "react";
import { ArrowLeft, ArrowUpRight, FlaskConical, Home, Pause, Play, Sparkles } from "lucide-react";
import { useStore } from "../lib/store";
import { useReducedMotion } from "../lib/useReducedMotion";
import { useCompanionControls } from "../components/doraemon/CompanionControls";
import type { CatMood } from "../components/CatMascot";
import "../components/doraemon/companion.css";
import { IS_DORAEMON_APP_PREVIEW } from "../lib/previewMode";

export default function AppPreviewChrome({ children }: { children: ReactNode }) {
  const preview = useCompanionControls();
  const s = useStore();
  const reduced = useReducedMotion();
  const hasStarted = s.session.messages.length > 0;
  useEffect(() => {
    if (!IS_DORAEMON_APP_PREVIEW) return;
    const title = document.title;
    document.title = "Doraemon · In-app preview";
    return () => { document.title = title; };
  }, []);
  if (!IS_DORAEMON_APP_PREVIEW) return <>{children}</>;

  function sample() {
    preview.setMood(null);
    if (hasStarted) s.send("Continue this sample gravity lesson.");
    else s.openSession({ title: "A little gravity lesson", topic: "Why do things fall?", mode: "understanding" });
  }
  return <div className="doraemon-app-preview">
    <div className="dora-app-toolbar" aria-label="Local preview controls">
      <span className="dora-app-preview-badge"><FlaskConical size={13} /><strong>Doraemon</strong><span>APP PREVIEW</span></span>
      <span className="dora-app-safe">Scripted replies · no API keys · nothing saved</span>
      <div className="dora-app-toolbar-actions">
        {hasStarted && <button type="button" onClick={() => { s.stop(); s.addSession(); preview.setMood(null); }} title="Back to welcome screen" aria-label="Back to welcome screen"><Home size={14} /></button>}
        <label className="dora-app-mood-select"><span className="sr-only">Companion reaction</span><select value={preview.mood ?? "live"} onChange={event => preview.setMood(event.target.value === "live" ? null : event.target.value as CatMood)}>
          <option value="live">Live reactions</option><option value="idle">Idle</option><option value="thinking">Thinking</option><option value="writing">Writing</option><option value="waiting">Waiting</option><option value="celebrate">Celebrate</option><option value="sleepy">Sleepy</option>
        </select></label>
        <button type="button" onClick={() => preview.setPaused(!preview.paused)} aria-label={preview.paused || reduced ? "Resume companion animation" : "Pause companion animation"} disabled={reduced} title={reduced ? "Motion is off because of your reduced-motion preference" : "Toggle companion animation"}>{preview.paused || reduced ? <Play size={13} /> : <Pause size={13} />}</button>
        <button type="button" className="dora-app-sample-button" onClick={sample} disabled={s.busy}><Sparkles size={13} />{s.busy ? "Sample in progress…" : hasStarted ? "Continue sample" : "Try a sample study"}</button>
        <a href="?demo=doraemon" className="dora-app-studio-link" title="Open the animation studio"><span>Motion studio</span><ArrowUpRight size={13} /></a>
        <a href="?app" className="dora-app-original-link" title="Open the live app"><ArrowLeft size={13} /><span>Live app</span></a>
      </div>
    </div>
    <div className="dora-app-body">{children}</div>
  </div>;
}
