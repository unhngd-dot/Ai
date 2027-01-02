import { describe, expect, it } from "vitest";
import { parsePlotSpec, tryCompileMath } from "./math";
import { classifyFigureFence, normalizeLessonMarkdown, normalizeMathMarkdown } from "./lessonFormat";
import { buildDoraemonSystemPrompt } from "./prompt";
import { isReasoningModelId } from "./clientAi";

describe("algebraic math compiler & plot parser", () => {
  it("evaluates implicit multiplication, powers, and trig safely without eval", () => {
    const fn = tryCompileMath("2x^2 + sin(0)");
    expect(fn).not.toBeNull();
    expect(fn!({ x: 3 })).toBeCloseTo(18);
  });

  it("parses multi-curve plot blocks with parameter sliders", () => {
    const parsed = parsePlotSpec(`
      f(x) = a*x^2 + b*x
      g(x) = 2*a*x + b
      a = 1 | 0 | 4 | 0.1
      b = 0 | -5 | 5 | 0.5
    `);
    expect(parsed.curves).toHaveLength(2);
    expect(parsed.params).toHaveLength(2);
    expect(parsed.params[0].name).toBe("a");
    expect(parsed.params[0].fixed).toBe(false);
  });
});

describe("lesson markdown & math normalizer", () => {
  it("normalizes \\[...\\] and \\(...\\) delimiters without touching inline code", () => {
    const normalized = normalizeMathMarkdown("Inline \\(v = f(x)\\) and `\\(literal\\)` plus \\[E = mc^2\\]");
    expect(normalized).toContain("$v = f(x)$");
    expect(normalized).toContain("`\\(literal\\)`");
    expect(normalized).toContain("$$\nE = mc^2\n$$");
  });

  it("holds incomplete figure fences while streaming and renders once closed", () => {
    const streamingText = normalizeLessonMarkdown("Intro\n```plot\nf(x) = x^2", true);
    expect(streamingText).toContain("```figureloading");

    const finishedText = normalizeLessonMarkdown("Intro\n```plot\nf(x) = x^2\n```", false);
    expect(finishedText).not.toContain("figureloading");
    expect(classifyFigureFence("plot", "f(x) = x^2")).toBe("plot");
    expect(classifyFigureFence("figure", '<svg viewBox="0 0 100 100"></svg>')).toBe("svg");
  });
});

describe("Doraemon study-mode teaching prompt", () => {
  it("uses the new goal-first tutoring contract in understanding mode", () => {
    const prompt = buildDoraemonSystemPrompt({
      mode: "understanding",
      topic: "Derivatives",
      displayName: "Sora",
      hasAssistantReply: false,
      sources: [],
      memory: [],
    });
    expect(prompt).toContain("You are **Doraemon**");
    expect(prompt).toContain("# Teaching mode");
    expect(prompt).toContain("Find the goal and the starting point");
    expect(prompt).toContain("Ask first.");
    expect(prompt).toContain("three to five questions");
    expect(prompt).toContain("tomorrow, in about three days, and in a week");
    expect(prompt).toContain("[!check]");
    expect(prompt).toContain("SOURCE HONESTY");
    expect(prompt).toContain('"Sora"');
  });

  it("removes the old immediate-teaching and practice-set instructions", () => {
    const prompt = buildDoraemonSystemPrompt({
      mode: "understanding",
      topic: "Thermodynamics",
      sources: [],
      memory: [],
    });
    expect(prompt).toContain("Close the session.");
    expect(prompt).toContain("review card");
    expect(prompt).toContain("Ask one question at a time and wait for the answer.");
    expect(prompt).not.toContain("Then answer or teach the requested topic immediately");
    expect(prompt).not.toContain("Start with why.");
    expect(prompt).not.toContain("3 practice problems of increasing difficulty");
    expect(prompt).not.toContain("Which problem would you like to attempt first?");
    expect(prompt).not.toContain("For exam prep");
  });

  it("uses direct-answer rules without forced checkpoints in chat mode", () => {
    const prompt = buildDoraemonSystemPrompt({
      mode: "chat",
      topic: "Rayleigh scattering",
      sources: [],
      memory: [],
    });
    expect(prompt).toContain("DIRECT ANSWERS RULES");
    expect(prompt).toContain("Do not add a [!check] callout");
    expect(prompt).toContain("Then answer or teach the requested topic immediately");
    expect(prompt).not.toContain("# Teaching mode");
  });
});

describe("reasoning model classification", () => {
  it("classifies o-series and gpt-5 reasoning models accurately", () => {
    expect(isReasoningModelId("o4-mini")).toBe(true);
    expect(isReasoningModelId("openai/o3-mini")).toBe(true);
    expect(isReasoningModelId("gpt-4.1-mini")).toBe(false);
    expect(isReasoningModelId("gemini-2.5-flash")).toBe(false);
  });
});
