import { describe, expect, it } from "vitest";
import { isReasoningModel } from "./modelReasoning";

describe("isReasoningModel", () => {
  it.each([
    "gpt-5.2",
    "gpt-5.5",
    "gpt-5",
    "gpt-6.2-sol",
    "GPT-5.2",
    "o1",
    "o1-preview",
    "o3-mini",
    "openai/gpt-5.2",
    "openai/o3-mini",
  ])("classifies %s as reasoning", (model) => {
    expect(isReasoningModel(model)).toBe(true);
  });

  it.each([
    "gpt-4o",
    "gpt-4o-mini",
    "gpt-5-chat-latest",
    "gpt-5-chat",
    "openai/gpt-oss-120b",
    "gpt-oss-20b",
    "claude-sonnet-4.5",
    "anthropic/claude-sonnet-4.5",
    "gemini-2.5-flash",
    "deepseek-chat",
    "deepseek-reasoner",
    "llama3.2",
    "",
  ])("classifies %s as non-reasoning", (model) => {
    expect(isReasoningModel(model)).toBe(false);
  });

  it("handles undefined/null", () => {
    expect(isReasoningModel(undefined)).toBe(false);
    expect(isReasoningModel(null)).toBe(false);
  });
});
