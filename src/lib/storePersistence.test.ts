import { describe, expect, it } from "vitest";
import {
  blankSession,
  DEFAULT_SETTINGS,
  duplicateSessionData,
  hideSetupInstruction,
  normalizeSettings,
  normalizeStoredSession,
} from "./storePersistence";
import { openingInstruction } from "./prompt";
import type { Session } from "./types";

describe("normalizeSettings", () => {
  it("fills defaults for empty input", () => {
    const s = normalizeSettings(undefined);
    expect(s.providerId).toBe(DEFAULT_SETTINGS.providerId);
    expect(s.models.openai).toBe("gpt-5.2");
    expect(s.appearance.font).toBe(DEFAULT_SETTINGS.appearance.font);
  });

  it("resets unknown and legacy demo providers to the first catalog provider", () => {
    expect(normalizeSettings({ providerId: "nope" }).providerId).toBe("openai");
    expect(normalizeSettings({ providerId: "demo" }).providerId).toBe("openai");
  });

  it("drops the legacy demo model entry and defaults a missing provider model", () => {
    const s = normalizeSettings({
      providerId: "groq",
      models: { demo: "x", groq: "" },
    } as never);
    expect(s.models.demo).toBeUndefined();
    expect(s.models.groq).toBe("openai/gpt-oss-120b");
  });

  it("keeps stored values over defaults", () => {
    const s = normalizeSettings({ providerId: "anthropic", temperature: 0.2 });
    expect(s.providerId).toBe("anthropic");
    expect(s.temperature).toBe(0.2);
  });
});

describe("normalizeStoredSession", () => {
  it("maps legacy modes to chat and strips examStyle", () => {
    const legacy = { ...blankSession(), mode: "quiz", examStyle: "strict" } as never;
    const out = normalizeStoredSession(legacy);
    expect(out.mode).toBe("chat");
    expect("examStyle" in out).toBe(false);
  });

  it("preserves the understanding mode", () => {
    const s = { ...blankSession(), mode: "understanding" as const };
    expect(normalizeStoredSession(s).mode).toBe("understanding");
  });
});

describe("hideSetupInstruction", () => {
  it("hides only the opening instruction user message", () => {
    const s: Session = {
      ...blankSession(),
      topic: "Limits",
      messages: [
        { id: "1", role: "user", content: openingInstruction({ ...blankSession(), topic: "Limits" }), createdAt: 1 },
        { id: "2", role: "user", content: "actual question", createdAt: 2 },
      ] as Session["messages"],
    };
    // openingInstruction depends only on topic/level/goal fields used here.
    const expected = openingInstruction(s);
    const withExpected: Session = {
      ...s,
      messages: s.messages.map((m) => (m.id === "1" ? { ...m, content: expected } : m)),
    };
    const out = hideSetupInstruction(withExpected);
    expect(out.messages[0].hidden).toBe(true);
    expect(out.messages[1].hidden).toBeUndefined();
  });
});

describe("duplicateSessionData", () => {
  it("remaps every id and suffixes the title", () => {
    const src: Session = {
      ...blankSession("Orig"),
      messages: [{ id: "a", role: "user", content: "hi", createdAt: 1, streaming: true }],
      memory: [{ id: "m", kind: "gap", text: "t", source: "student", createdAt: 1, reviews: 0 }],
      problems: [{ id: "p", text: "q", tier: 1, status: "untried", attempt: "", hints: [], createdAt: 1 }],
      sources: [{ id: "s", title: "doc", text: "x", chars: 1, addedAt: 1 }],
    };
    const copy = duplicateSessionData(src);
    expect(copy.id).not.toBe(src.id);
    expect(copy.title).toBe("Orig (copy)");
    expect(copy.messages[0].id).not.toBe("a");
    expect(copy.messages[0].streaming).toBe(false);
    expect(copy.memory[0].id).not.toBe("m");
    expect(copy.problems[0].id).not.toBe("p");
    expect(copy.sources[0].id).not.toBe("s");
    expect(copy.memory[0].text).toBe("t");
  });
});
