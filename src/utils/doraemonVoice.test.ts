// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveVoiceTransport } from "./doraemonVoice";

describe("doraemonVoice transport resolution", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.unstubAllEnvs();
  });

  it("returns none when no server proxy token or user key exists", () => {
    expect(resolveVoiceTransport()).toEqual({ kind: "none" });
  });

  it("uses authenticated server proxy when VITE_SERVER_URL and fp_token are present", () => {
    vi.stubEnv("VITE_SERVER_URL", "https://api.example.com/");
    window.sessionStorage.setItem("fp_token", "session-tok-123");
    expect(resolveVoiceTransport()).toEqual({
      kind: "proxy",
      url: "https://api.example.com/api/tts",
      token: "session-tok-123",
    });
  });

  it("does not fall back to any VITE_FISH_API_KEY env var", () => {
    vi.stubEnv("VITE_FISH_API_KEY", "should-never-be-read");
    expect(resolveVoiceTransport()).toEqual({ kind: "none" });
  });
});

describe("voice failure messages", () => {
  it("explains a server sign-in problem", async () => {
    const { describeVoiceFailure } = await import("./doraemonVoice");
    expect(describeVoiceFailure(401, true)).toMatch(/Sign in again/);
  });

  it("explains a rejected Fish key", async () => {
    const { describeVoiceFailure } = await import("./doraemonVoice");
    expect(describeVoiceFailure(403, false)).toMatch(/Fish rejected your voice key/);
  });

  it("explains an unreachable voice service", async () => {
    const { describeVoiceFailure } = await import("./doraemonVoice");
    expect(describeVoiceFailure(0, true)).toMatch(/Couldn't reach/);
  });
});
