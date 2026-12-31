import { describe, expect, it } from "vitest";
import { normalizeMathMarkdown as normalize } from "./lessonMath";

describe("lesson maths normalization", () => {
  it("puts compact display expressions on their own block lines", () => {
    expect(normalize("Before $$x^2$$ after")).toBe("Before \n\n$$\nx^2\n$$\n\n after");
  });
  it("converts multiline bracket delimiters without damaging TeX", () => {
    const output = normalize(String.raw`\[\begin{aligned}a&=b\\c&=d\end{aligned}\]`);
    expect(output).toContain("$$\n\\begin{aligned}a&=b\\\\c&=d\\end{aligned}\n$$");
  });
  it("normalizes parenthesized inline maths", () => {
    expect(normalize(String.raw`Use \( x+1 \) here.`)).toBe("Use $x+1$ here.");
  });
  it.each(["```", "~~~~", "````"])("preserves %s fenced source and normalizes maths after it", fence => {
    const code = `${fence}\n\\[x\\] $$literal$$\n${fence}`;
    const output = normalize(`${code}\n\\(y\\)`);
    expect(output).toContain(code);
    expect(output).toContain("$y$");
  });
  it("leaves inline code untouched", () => {
    expect(normalize('`\\(x\\)` and ``$$x$$``')).toBe('`\\(x\\)` and ``$$x$$``');
  });
  it("preserves quote context around display maths", () => {
    const output = normalize("> [!note] Formula\n> \\[x+1\\]");
    expect(output.split("\n").every(line => line.startsWith(">"))).toBe(true);
    expect(output).toContain("> $$\n> x+1\n> $$");
  });
  it("keeps partial streaming input readable and stable", () => {
    expect(normalize("A \\[x+")).toBe("A \\[x+");
    expect(normalize("```tex\n\\[x+")).toContain("\\[x+");
  });
});
