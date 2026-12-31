import { describe, expect, it } from "vitest";
import { detectMemoryCue } from "./memoryCue";

describe("detectMemoryCue", () => {
  it("logs gaps from first-person statements", () => {
    expect(detectMemoryCue("I'm lost on this integral.")?.kind).toBe("gap");
    expect(detectMemoryCue("I don't understand why we flip the inequality.")?.kind).toBe("gap");
    expect(detectMemoryCue("I have no idea where to start.")?.kind).toBe("gap");
  });

  it("uses the matched sentence, not the whole message", () => {
    const cue = detectMemoryCue("Thanks for the last answer! I'm stuck on question 3. Please help.");
    expect(cue?.kind).toBe("gap");
    expect(cue?.text).toContain("stuck on question 3");
    expect(cue?.text).not.toContain("Thanks");
  });

  it("prefixes the topic for gaps when known", () => {
    expect(detectMemoryCue("I'm lost.", "Limits")?.text).toBe("Limits: I'm lost.");
  });

  it("treats negated gaps as known", () => {
    expect(detectMemoryCue("I'm not lost anymore, it clicked.")?.kind).toBe("known");
  });

  it("ignores quoted speech about other people", () => {
    expect(detectMemoryCue('My friend said "I\'m lost on this"')).toBeNull();
  });

  it("logs known, preference, goal and term cues", () => {
    expect(detectMemoryCue("I already know derivatives, skip to integrals.")?.kind).toBe("known");
    expect(detectMemoryCue("We covered integration last week.")?.kind).toBe("known");
    expect(detectMemoryCue("I prefer learning with diagrams and examples.")?.kind).toBe("preference");
    expect(detectMemoryCue("My exam is on Friday and it counts for 40%.")?.kind).toBe("goal");
    expect(detectMemoryCue("My lecturer calls it the kernel.")?.kind).toBe("term");
    expect(detectMemoryCue("In lecture they defined it differently.")?.kind).toBe("term");
  });

  it("does not log plain questions or neutral statements", () => {
    expect(detectMemoryCue("What is photosynthesis?")).toBeNull();
    expect(detectMemoryCue("Can you explain recursion?")).toBeNull();
    expect(detectMemoryCue("Please show me an example.")).toBeNull();
    expect(detectMemoryCue("")).toBeNull();
  });
});
