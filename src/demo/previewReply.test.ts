import { afterEach, describe, expect, it, vi } from "vitest";
import { previewReplyText, streamPreviewReply } from "./previewReply";
import { checkpointOf } from "../lib/extract";
import type { StreamArgs } from "../lib/api";
import type { Session } from "../lib/types";

const session: Session = {
  id: "sample", title: "Sample gravity lesson", topic: "Why do things fall?", level: "", goal: "", timeBudget: "",
  mode: "understanding", messages: [], memory: [], sources: [], problems: [], createdAt: 0, updatedAt: 0, started: true,
};
function args(overrides: Partial<StreamArgs> = {}): StreamArgs {
  return {
    providerId: "openai", model: "unused", systemPrompt: "unused", messages: [], temperature: 0, topP: 1,
    maxTokens: 1000, stream: true, keys: {}, customBaseUrl: "", session,
    signal: new AbortController().signal, onDelta: vi.fn(), onFirstToken: vi.fn(), ...overrides,
  };
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("local scripted preview transport", () => {
  it("ends a Deep concepts sample with a real waiting-state checkpoint", () => {
    const text = previewReplyText(args());
    expect(checkpointOf(text)).toContain("is gravity still pulling");
    expect(text).toContain("Gravity");
  });
  it("previews warm answers and the SVG-header regression without a real account", () => {
    const text = previewReplyText(args());
    expect(text).toContain("Of course—");
    expect(text).toContain("```svg <svg");
    expect(text).toContain("A mutual pull");
    expect(text).not.toContain("Hana");
  });
  it("does not add forced checkpoints to a Direct answers sample", () => {
    const text = previewReplyText(args({ session: { ...session, mode: "chat" } }));
    expect(checkpointOf(text)).toBeNull();
    expect(text).not.toContain("[!check]");
  });
  it("has a distinct follow-up lesson", () => {
    const text = previewReplyText(args({ messages: [{ id: "a", role: "assistant", content: "First lesson", createdAt: 0 }] }));
    expect(text).toContain("9.8");
    expect(checkpointOf(text)).toContain("feather");
  });
  it("streams exactly the fixed text without touching fetch", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(() => { throw new Error("Unexpected provider request"); });
    vi.stubGlobal("fetch", fetch);
    const request = args();
    let received = "";
    request.onDelta = chunk => { received += chunk; };
    const result = streamPreviewReply(request);
    await vi.advanceTimersByTimeAsync(1499);
    expect(received).toBe("");
    await vi.runAllTimersAsync();
    expect(received).toBe((await result).text);
    expect(request.onFirstToken).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
    expect((await result).request.url).toBe("local:scripted-doraemon-preview");
  });
  it("supports Stop before the first token and cleans up timers", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const request = args({ signal: controller.signal });
    const result = streamPreviewReply(request).catch(error => error);
    controller.abort();
    expect((await result).name).toBe("AbortError");
    expect(request.onDelta).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
  it("supports Stop during a streamed reply", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const request = args({ signal: controller.signal });
    const result = streamPreviewReply(request).catch(error => error);
    await vi.advanceTimersByTimeAsync(1800);
    expect(request.onDelta).toHaveBeenCalled();
    controller.abort();
    expect((await result).name).toBe("AbortError");
    expect(vi.getTimerCount()).toBe(0);
  });
});
