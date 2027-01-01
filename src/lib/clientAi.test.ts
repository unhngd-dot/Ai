import { describe, expect, it } from "vitest";
import { isTransientNetworkError } from "./clientAi";

describe("transient network error detection", () => {
  it("retries socket-level drops seen on mobile", () => {
    expect(isTransientNetworkError("Software caused connection abort")).toBe(true);
    expect(isTransientNetworkError("Connection reset by peer")).toBe(true);
    expect(isTransientNetworkError("Request timed out")).toBe(true);
  });

  it("does not retry errors that will fail again", () => {
    expect(isTransientNetworkError("Invalid API key")).toBe(false);
    expect(isTransientNetworkError("model not found")).toBe(false);
  });
});
