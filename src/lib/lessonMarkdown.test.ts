import { describe, expect, it } from "vitest";
import { normalizeLessonMarkdown as normalize, figureKind } from "./lessonMarkdown";

describe("visual fences", () => {
  it("preserves SVG on the opening line rather than discarding the shape", () => {
    const shape = '<svg viewBox="0 0 200 100"><circle cx="50" cy="50" r="30" /></svg>';
    expect(normalize('```svg ' + shape + '\n```')).toBe('```svg\n' + shape + '\n```');
  });
  it("preserves Mermaid headers supplied as fence metadata", () => {
    expect(normalize('```mermaid flowchart LR\nA --> B\n```')).toContain('```mermaid\nflowchart LR\nA --> B');
  });
  it("still supports plot expressions and diagram captions in fence metadata", () => {
    expect(normalize('```plot f(x) = x^2\n```')).toContain('plot\nf(x) = x^2');
    expect(normalize('```diagram A chain\n[A] -> [B]\n```')).toContain('diagram\nlabel: A chain');
  });
  it("does not turn a Mermaid header into a caption", () => {
    expect(normalize('```diagram flowchart LR\nA --> B\n```')).toContain('diagram\nflowchart LR');
  });
  it.each(['```', '~~~~', '````'])("waits only for a streaming %s figure and attempts final EOF fences", fence => {
    const partial = `${fence}mermaid\nflowchart LR\nA --> B`;
    expect(normalize(partial, true)).toContain('figureloading');
    expect(normalize(partial, false)).not.toContain('figureloading');
    expect(normalize(partial + '\n' + fence, true)).not.toContain('figureloading');
  });
  it("does not close a long fence with shorter backticks or change literal source", () => {
    const code = '````js\n```\nconst x = "\\(literal\\)";\n````';
    expect(normalize(code, true)).toBe(code);
    expect(normalize('````svg\n<svg>\n```', true)).toContain('figureloading');
  });
});

describe("figure content routing", () => {
  it("recognizes actual SVG/Mermaid in ambiguous figure and graph aliases", () => {
    expect(figureKind('figure', '<svg viewBox="0 0 1 1"></svg>')).toBe('svg');
    expect(figureKind('diagram', '<svg viewBox="0 0 1 1"></svg>')).toBe('svg');
    expect(figureKind('graph', 'graph LR\nA --> B')).toBe('mermaid');
    expect(figureKind('figure', 'sequenceDiagram\nA->>B: Hello')).toBe('mermaid');
  });
  it("does not render figures inside unrelated literal code blocks", () => {
    expect(figureKind('javascript', '<svg></svg>')).toBeNull();
    expect(figureKind('html', '<div>hello</div>')).toBeNull();
    expect(figureKind('plot', 'f(x) = x^2')).toBe('plot');
    expect(figureKind('diagram', '[A] -> [B]')).toBe('diagram');
  });
});
