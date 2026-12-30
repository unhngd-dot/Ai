import { describe, expect, it } from "vitest";
import { checkpointOf, extractProblems } from "./extract";

describe("checkpointOf", () => {
  it("returns the last explicit [!check] question", () => {
    const text = [
      "Here is the intuition behind the derivative.",
      "> [!check] Why does the limit need h → 0?",
      "> Because the slope only becomes the tangent in that limit.",
      "> [!check] What happens if h is negative?",
      "> Think about the direction of the secant.",
    ].join("\n");
    expect(checkpointOf(text)).toBe("What happens if h is negative?");
  });

  it("still finds the question when the model puts a label on the tag line", () => {
    const text = [
      "Convolution flips one function and slides it across the other. ".repeat(6),
      "> [!check] Checkpoint",
      "> How does the flip change the result for a symmetric signal?",
    ].join("\n");
    expect(checkpointOf(text)).toBe("How does the flip change the result for a symmetric signal?");
  });

  it("ignores very short turns", () => {
    expect(checkpointOf("> [!check] Got it?")).toBeNull();
    expect(checkpointOf("")).toBeNull();
  });

  it("accepts a closing question in a substantial explanation", () => {
    const body = "The gradient points uphill. ".repeat(30);
    expect(checkpointOf(`${body}\nHow would you find the steepest descent?`)).toBe(
      "How would you find the steepest descent?",
    );
  });

  it("rejects a trailing question in a one-liner", () => {
    expect(checkpointOf("Derivatives measure change. Does that make sense?")).toBeNull();
  });

  it("cleans markdown and LaTeX out of the question", () => {
    const body = "A long explanation about flux. ".repeat(30);
    const text = `${body}\n> [!check] What is $\\nabla \\cdot \\mathbf{E}$ when **charge** is zero?`;
    expect(checkpointOf(text)).toBe("What is \\nabla \\cdot \\mathbf{E} when charge is zero?");
  });
});

describe("extractProblems", () => {
  it("pulls a numbered practice list out of a reply", () => {
    const text = [
      "That is the whole idea.",
      "",
      "Practice problems:",
      "1. Differentiate x^2 sin x.",
      "2. Find the tangent at x = 1.",
      "3. Prove the product rule from the limit definition.",
    ].join("\n");

    const problems = extractProblems(text);
    expect(problems).toHaveLength(3);
    expect(problems[0]).toEqual({ text: "Differentiate x^2 sin x.", tier: 1 });
    expect(problems[2].tier).toBe(3);
  });

  it("returns nothing when there is no practice section", () => {
    expect(extractProblems("Just an explanation with 1. a stray number.")).toEqual([]);
  });

  it("drops duplicates and keeps the list to five items", () => {
    const list = Array.from({ length: 8 }, (_, i) => `${i + 1}. Same problem statement here`).join("\n");
    const problems = extractProblems(`Practice problems:\n${list}`);
    expect(problems).toHaveLength(1);
  });

  it("caps the tier at 1-3 even for longer lists", () => {
    const list = Array.from({ length: 5 }, (_, i) => `${i + 1}. A distinct practice problem number ${i}`).join("\n");
    const problems = extractProblems(`Practice problems:\n${list}`);
    expect(problems.map((p) => p.tier)).toEqual([1, 2, 3, 3, 3]);
  });
});
