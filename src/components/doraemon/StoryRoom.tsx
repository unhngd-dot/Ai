import type { ReactNode } from "react";

/** Lightweight scenery around the actual 3D companion; no remote illustration. */
export default function StoryRoom({ children, greeting, curious }: { children: ReactNode; greeting: boolean; curious: boolean }) {
  return <div className="story-room">
    <div className="story-room-art" aria-hidden="true">
      <div className="story-window"><i className="story-cloud cloud-one" /><i className="story-cloud cloud-two" /><i className="story-window-cross" /></div>
      <span className="story-sun" />
      <div className="story-shelf"><i /><i /><i /><span>✦</span></div>
      <div className="story-anywhere-door"><i /><span /></div>
      <span className="story-room-star star-one">✦</span><span className="story-room-star star-two">✧</span>
      <div className="story-room-floor" />
    </div>
    <span className="story-room-speech">{greeting ? "An adventure? With you? Always!" : curious ? "Ooh, let’s figure that out together." : "There’s a whole world of ‘why’ out there."}</span>
    <div className="story-room-character">{children}</div>
    <span className="story-room-caption">22nd-century friend. Right-here-with-you energy.</span>
  </div>;
}
