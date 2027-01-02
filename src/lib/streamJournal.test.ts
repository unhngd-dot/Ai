import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  STREAM_RESTORE_WINDOW_MS,
  beginStream,
  endStream,
  isRestorableStream,
  patchStream,
  readStream,
  type StreamJournal,
} from "./streamJournal";

const base: StreamJournal = {
  assistantId: "stream_a_1",
  studyId: "study_1",
  modelId: "gemini-2.5-flash",
  providerId: "gemini",
  mode: "understanding",
  content: "The derivative is",
  startedAt: 1_000,
  updatedAt: 1_000,
};

describe("stream journal", () => {
  it("restores only fresh, non-empty answers", () => {
    const now = base.updatedAt + 60_000;
    expect(isRestorableStream(base, now)).toBe(true);
    expect(isRestorableStream({ ...base, content: "   " }, now)).toBe(false);
    expect(isRestorableStream({ ...base, updatedAt: now - STREAM_RESTORE_WINDOW_MS - 1 }, now)).toBe(false);
    expect(isRestorableStream(null, now)).toBe(false);
  });
});

describe("stream journal storage", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("keeps the words that had arrived and clears them when the turn ends", () => {
    beginStream({ assistantId: "a1", studyId: "s1", modelId: "m", providerId: "gemini", mode: "chat" });
    patchStream("Half an answer");
    const saved = readStream();
    expect(saved?.content).toBe("Half an answer");
    expect(saved?.studyId).toBe("s1");

    endStream();
    expect(readStream()).toBeNull();
  });

  it("throttles writes while streaming", () => {
    vi.useFakeTimers();
    beginStream({ assistantId: "a1", studyId: "s1", modelId: "m", providerId: "gemini", mode: "chat" });
    const writes: string[] = [];
    const spy = vi.spyOn(globalThis.localStorage, "setItem").mockImplementation((k: string, v: string) => {
      writes.push(v);
      store.set(k, v);
    });

    patchStream("one");
    patchStream("one two");
    patchStream("one two three");
    expect(writes).toHaveLength(1);

    vi.advanceTimersByTime(600);
    expect(writes.length).toBe(2);
    expect(JSON.parse(writes[writes.length - 1]).content).toBe("one two three");
    spy.mockRestore();
  });
});
