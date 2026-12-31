import { afterEach, describe, expect, it, vi } from "vitest";
import { repairMermaidLabels, renderMermaidDiagram, withRenderTimeout } from "./diagramRender";

afterEach(() => vi.useRealTimers());
describe("bounded diagram rendering", () => {
  it("repairs common unquoted parentheses while keeping valid syntax", () => {
    expect(repairMermaidLabels('flowchart LR\nA[Shape (circle)] --> B[Area]')).toContain('A["Shape (circle)"]');
    expect(repairMermaidLabels('flowchart LR\nA["Shape (circle)"]')).toContain('A["Shape (circle)"]');
  });
  it("settles successful work and removes its timeout", async () => {
    vi.useFakeTimers();
    expect(await withRenderTimeout(Promise.resolve('svg'))).toBe('svg');
    expect(vi.getTimerCount()).toBe(0);
  });
  it("turns stalled rendering into an actionable error, not an endless spinner", async () => {
    vi.useFakeTimers();
    const result = withRenderTimeout(new Promise<never>(() => {}), 100).catch(error => error);
    await vi.advanceTimersByTimeAsync(100);
    expect((await result).message).toContain('retry or view its source');
    expect(vi.getTimerCount()).toBe(0);
  });
  it("propagates rendering errors and clears its timer", async () => {
    vi.useFakeTimers();
    await expect(withRenderTimeout(Promise.reject(new Error('Bad syntax')))).rejects.toThrow('Bad syntax');
    expect(vi.getTimerCount()).toBe(0);
  });
  it("rejects empty or oversized diagrams before loading the renderer", async () => {
    await expect(renderMermaidDiagram('', 'empty', {})).rejects.toThrow('empty');
    await expect(renderMermaidDiagram('x'.repeat(25001), 'large', {})).rejects.toThrow('too large');
  });
});
