import { describe, expect, it } from "vitest";
import { latexToSpeech, splitForSpeech, toSpeechText } from "./speechText";

describe("read-aloud equation speech", () => {
  it("speaks fractions, powers, roots and big operators instead of dropping them", () => {
    const spoken = latexToSpeech("\\frac{a+b}{c} + x^2 + \\sqrt{x} + \\sum_{i=1}^{n} i");
    expect(spoken).toContain("over");
    expect(spoken).toContain("squared");
    expect(spoken).toContain("square root of x");
    expect(spoken).toContain("sum from i equals 1 to n");
    expect(spoken).not.toMatch(/\\|\{|\}/);
  });

  it("reads display and inline math inside a reply", () => {
    const text = toSpeechText("Energy is $E = mc^2$, and\n\n$$\\int_0^1 f(x)\\,dx = \\alpha$$\n\nDone.");
    expect(text).toContain("E equals mc squared");
    expect(text).toContain("integral from 0 to 1");
    expect(text).toContain("alpha");
    expect(text).not.toContain("$");
  });

  it("does not read currency as math and keeps callout words", () => {
    const text = toSpeechText("It costs $5 and $10.\n> [!why] Because it matters.");
    expect(text).toContain("$5");
    expect(text).toContain("Why this matters.");
  });

  it("replaces figure fences with a note instead of reading their source", () => {
    const text = toSpeechText("Look:\n```plot\nf(x) = x^2\n```\nNice.");
    expect(text).toContain("See the figure on your screen.");
    expect(text).not.toContain("f(x)");
  });

  it("splits long replies into chunks without losing any text", () => {
    const sentence = "This is a sentence about derivatives. ";
    const text = sentence.repeat(60).trim();
    const chunks = splitForSpeech(text, 450);
    expect(chunks.length).toBeGreaterThan(1);
    chunks.forEach((c) => expect(c.length).toBeLessThanOrEqual(450));
    expect(chunks.join(" ").replace(/\s+/g, " ")).toBe(text.replace(/\s+/g, " "));
  });
});
