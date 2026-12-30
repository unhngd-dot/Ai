import { describe, expect, it } from "vitest";
import { compile, parsePlot, tryCompile } from "./math";

describe("compile", () => {
  it("evaluates a function of x with parameters", () => {
    const f = compile("a*x^2 + b*x + c");
    expect(f({ x: 2, a: 1, b: 3, c: -4 })).toBe(6);
  });

  it("respects operator precedence and unary minus", () => {
    expect(compile("1 + 2 * 3")({})).toBe(7);
    expect(compile("(1 + 2) * 3")({})).toBe(9);
    expect(compile("-x^2")({ x: 3 })).toBe(-9);
    expect(compile("2^3^2")({})).toBe(512);
  });

  it("supports the maths functions the figure blocks advertise", () => {
    expect(compile("sin(0)")({})).toBe(0);
    expect(compile("cos(0)")({})).toBe(1);
    expect(compile("ln(e)")({})).toBeCloseTo(1, 12);
    expect(compile("sqrt(16)")({})).toBe(4);
    expect(compile("abs(-3)")({})).toBe(3);
    expect(compile("exp(0)")({})).toBe(1);
  });

  it("keeps parameter sliders live as values change", () => {
    const f = compile("k*x");
    expect(f({ x: 2, k: 1 })).toBe(2);
    expect(f({ x: 2, k: 5 })).toBe(10);
  });

  it("treats single-letter names as slider variables and anything else as an error", () => {
    const f = compile("k * 2");
    expect(f({})).toBe(0);
    expect(f({ k: 4 })).toBe(8);
    expect(() => compile("nope * 2")({})).toThrow(/unknown symbol/i);
  });

  it("throws on malformed expressions", () => {
    expect(() => compile("1 +")).toThrow();
    expect(() => compile("sin(")).toThrow();
    expect(tryCompile("1 +")).toBeNull();
    expect(tryCompile("x^2")).not.toBeNull();
  });
});

describe("parsePlot", () => {
  it("reads the main curve, comparison curves and slider definitions", () => {
    const parsed = parsePlot(
      [
        "f(x) = a*x^2 + b",
        "g(x) = 2*a*x",
        "a = 1 | 0 | 4 | 0.1",
        "b = 0 | -10 | 10 | 0.5",
        "label: a family of parabolas",
      ].join("\n"),
    );

    expect(parsed.expr).toBe("a*x^2 + b");
    expect(parsed.curves.map((c) => c.name)).toEqual(["f(x)", "g(x)"]);
    expect(parsed.params.map((p) => p.name)).toEqual(["a", "b"]);
    expect(parsed.params[0]).toMatchObject({ value: 1, min: 0, max: 4, step: 0.1, fixed: false });
    expect(parsed.label).toBe("a family of parabolas");
  });

  it("defaults a slider range around the starting value", () => {
    const parsed = parsePlot("f(x) = k*x\nk = 3");
    expect(parsed.params[0]).toMatchObject({ name: "k", value: 3, fixed: true });
    expect(parsed.params[0].min).toBeLessThan(3);
    expect(parsed.params[0].max).toBeGreaterThan(3);
  });

  it("clamps a starting value into its slider range", () => {
    const parsed = parsePlot("f(x) = k*x\nk = 99 | 0 | 10 | 1");
    expect(parsed.params[0].value).toBe(10);
  });

  it("still returns an expression when only a bare formula is given", () => {
    const parsed = parsePlot("f(x) = x^2");
    expect(parsed.expr).toBe("x^2");
    expect(parsed.curves[0]).toEqual({ name: "f(x)", expr: "x^2" });
    expect(parsed.params).toEqual([]);
  });
});
