import type { StreamArgs, StreamResult } from "../lib/api";

/** Fixed content, explicitly labelled in the UI. Never sends a network request. */
export function previewReplyText(args: Pick<StreamArgs, "messages" | "session">): string {
  const followUp = args.messages.some(message => message.role === "assistant" && message.content);
  const lesson = followUp
    ? "That’s the idea in this sample: **Earth pulls the object toward its centre.** The object pulls on Earth too, but Earth is so massive that its movement is tiny.\n\nNear Earth’s surface, gravity gives falling objects about **9.8 metres per second more speed each second**, if we ignore air resistance. A feather and a bowling ball accelerate at the same rate in a vacuum.\n\nThat’s one little piece of the universe making a bit more sense."
    : "**Gravity is an attraction between things that have mass.** Earth has a lot of mass, so its pull on everyday objects is easy to notice. Let go of a ball and Earth pulls it toward its centre—that’s why it falls.\n\nThe surprising part? The ball pulls on Earth too. Earth barely moves because it is so much more massive.\n\nThink of it as a mutual pull, not something that only switches on when you drop an object.";
  if (args.session.mode !== "understanding") return lesson;
  return lesson + (followUp
    ? "\n\n> [!check] In a vacuum, which lands first: a feather or a bowling ball dropped from the same height?\n> Try applying the idea without air resistance."
    : "\n\n> [!check] When you hold a ball still in your hand, is gravity still pulling on it?\n> Think about what stops it from falling.");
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
