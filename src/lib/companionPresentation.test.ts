import { describe, expect, it } from "vitest";
import { scheduleReaction as step, type ReactionFrame } from "./companionPresentation";

describe("companion presentation timing (never delays message delivery)", () => {
  const thinking: ReactionFrame = { mood: "thinking", since: 0, queue: [] };
  it("makes a fast complete reply visibly think, write, then celebrate", () => {
    let frame = step(thinking, "celebrate", 20);
    expect(frame.mood).toBe("thinking");
    expect(frame.queue).toEqual(["writing", "celebrate"]);
    frame = step(frame, "celebrate", 1800);
    expect(frame.mood).toBe("writing");
    frame = step(frame, "celebrate", 4400);
    expect(frame.mood).toBe("celebrate");
    frame = step(frame, "waiting", 4500);
    expect(frame.mood).toBe("celebrate");
    expect(step(frame, "waiting", 9400).mood).toBe("waiting");
  });
  it("lets long-running streams move to writing without extra waiting", () => {
    const frame = step(thinking, "writing", 4000);
    expect(frame).toEqual({ mood: "writing", since: 4000, queue: [] });
  });
  it("clears stale reactions immediately for a new turn, errors or reduced motion", () => {
    const frame = step(thinking, "celebrate", 20);
    expect(step(frame, "idle", 30, true)).toEqual({ mood: "idle", since: 30, queue: [] });
    expect(step(frame, "thinking", 30, true).queue).toEqual([]);
  });
  it("does not duplicate repeated target states", () => {
    const frame = step(thinking, "writing", 20);
    expect(step(frame, "writing", 30).queue).toEqual(["writing"]);
  });
});
