import { describe, expect, it } from "vitest";
import { classifyReleaseResponse } from "./releaseCheck";

describe("classifyReleaseResponse", () => {
  it("treats 2xx as a usable release response", () => {
    expect(classifyReleaseResponse(200)).toEqual({ kind: "release" });
    expect(classifyReleaseResponse(204)).toEqual({ kind: "release" });
  });

  it("treats 404 as unavailable (private repo or no published release)", () => {
    expect(classifyReleaseResponse(404)).toEqual({ kind: "unavailable" });
  });

  it("treats 403/429 as rate limited", () => {
    expect(classifyReleaseResponse(403)).toEqual({ kind: "rate-limited" });
    expect(classifyReleaseResponse(429)).toEqual({ kind: "rate-limited" });
  });

  it("keeps other statuses as failures with their code", () => {
    expect(classifyReleaseResponse(500)).toEqual({ kind: "failed", status: 500 });
    expect(classifyReleaseResponse(502)).toEqual({ kind: "failed", status: 502 });
  });
});
