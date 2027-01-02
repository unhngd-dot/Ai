import { describe, expect, it } from "vitest";
import { buildDoraemonSystemPrompt } from "./prompt";

const chatPrompt = buildDoraemonSystemPrompt({ mode: "chat", sources: [], memory: [] });
const studyPrompt = buildDoraemonSystemPrompt({ mode: "understanding", sources: [], memory: [] });

describe("figure guidance in the system prompt", () => {
  it("tells the model which tool answers which kind of request", () => {
    for (const prompt of [chatPrompt, studyPrompt]) {
      expect(prompt).toContain("WHICH TOOL — decide from what I actually asked for");
      expect(prompt).toContain("ATOMIC / STRUCTURAL TEMPLATE");
      expect(prompt).toContain("```svg");
      expect(prompt).toContain("BEFORE EMITTING IT, CHECK");
    }
  });

  it("hard-routes a drawing request away from charts, tables and node graphs", () => {
    // This is the rule whose absence made "draw an atom" come back as a bar
    // chart or a force-directed graph.
    expect(chatPrompt).toContain('never answer "draw/show me X" with a chart');
    expect(chatPrompt).toContain("If the thing has parts, positions, or a shape, it is ```svg");
    expect(chatPrompt).toContain("A chart answers \"how much\"");
  });

  it("stops the model answering a drawing with the text-only image fence", () => {
    expect(chatPrompt).toContain("never answer a drawing request with ```image");
    expect(chatPrompt).toContain("the app cannot display photographs");
    expect(chatPrompt).toContain("TEXT ONLY, NOT A PICTURE");
  });

  it("demands real structure and honest idealisation", () => {
    expect(chatPrompt).toContain("ACCURACY — a wrong picture is worse than no picture");
    expect(chatPrompt).toContain("the correct number of parts");
    expect(chatPrompt).toContain("Never put a number on a drawing unless it is real");
    expect(chatPrompt).toContain("Never use it when I ask you to draw");
  });

  it("keeps the no-execution contract and the emit checklist", () => {
    expect(chatPrompt).toContain("the interface executes NO code from you");
    expect(chatPrompt).toContain("</svg> present");
    expect(chatPrompt).toContain('one <g class="hl">');
    expect(studyPrompt).toContain("the interface executes NO code from you");
  });
});
