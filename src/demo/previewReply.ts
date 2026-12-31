import type { StreamArgs, StreamResult } from "../lib/api";

/** Fixed content, explicitly labelled in the UI. Never sends a network request. */
export function previewReplyText(args: Pick<StreamArgs, "messages" | "session">): string {
  const followUp = args.messages.some(message => message.role === "assistant" && message.content);
  const lesson = followUp
    ? "That’s the idea in this sample: **Earth pulls the object toward its centre.** The object pulls on Earth too, but Earth is so massive that its movement is tiny.\n\nNear Earth’s surface, gravity gives falling objects about **9.8 metres per second more speed each second**, if we ignore air resistance. A feather and a bowling ball accelerate at the same rate in a vacuum.\n\nThat’s one little piece of the universe making a bit more sense."
    : "Of course—let’s make a little sense of it together. **Gravity is an attraction between things that have mass.** Earth has a lot of mass, so its pull on everyday objects is easy to notice. Let go of a ball and Earth pulls it toward its centre—that’s why it falls.\n\nThe surprising part? The ball pulls on Earth too. Earth barely moves because it is so much more massive.\n\nThink of it as a mutual pull, not something that only switches on when you drop an object.";
  if (args.session.mode !== "understanding") return lesson;
  // Deliberately put SVG on the fence header: this exercises the shape-rendering
  // regression in the safe sample too, without provider calls or account access.
  const shape = '<svg viewBox="0 0 480 160" role="img" aria-label="A ball and Earth pull toward each other"><circle cx="80" cy="70" r="20" fill="#ebc474" stroke="#9e7942" stroke-width="2"/><circle cx="385" cy="75" r="48" fill="#a8d6e5" stroke="#087eae" stroke-width="2"/><path d="M120 58H245M325 92H220" fill="none" stroke="#476c80" stroke-width="3"/><path d="m245 58-11-7v14Zm-25 34 11-7v14Z" fill="#476c80"/><text x="80" y="119" text-anchor="middle" font-size="19" fill="#234559">Ball</text><text x="385" y="143" text-anchor="middle" font-size="19" fill="#234559">Earth</text><text x="232" y="143" text-anchor="middle" font-size="19" fill="#234559">A mutual pull</text></svg>';
  const visual = followUp ? "" : `\n\n\`\`\`svg ${shape}\n\`\`\``;
  return lesson + visual + (followUp
    ? "\n\n> [!check] In a vacuum, which lands first: a feather or a bowling ball dropped from the same height?"
    : "\n\n> [!check] When you hold a ball still in your hand, is gravity still pulling on it?");
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException("Stopped", "AbortError")); return; }
    const abort = () => { clearTimeout(timer); reject(new DOMException("Stopped", "AbortError")); };
    const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });
}

export async function streamPreviewReply(args: StreamArgs): Promise<StreamResult> {
  const text = previewReplyText(args);
  const start = performance.now();
  await wait(1500, args.signal);
  args.onFirstToken?.();
  for (const chunk of text.match(/[\s\S]{1,16}/g) ?? []) {
    if (args.signal.aborted) throw new DOMException("Stopped", "AbortError");
    args.onDelta(chunk);
    await wait(95, args.signal);
  }
  return { text, ms: performance.now() - start, tokens: Math.ceil(text.length / 3.8), request: { url: "local:scripted-doraemon-preview", body: { sample: "gravity" } } };
}
