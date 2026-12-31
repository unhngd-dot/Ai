import { describe, expect, it } from "vitest";
import { isTrustedUpdateApkUrl, parseUpdateManifest, toAvailableUpdate } from "./updateManifest";

const GOOD_URL = "https://unhngd-dot.github.io/doraemon/doraemon-v1.2.0.apk";
const GOOD_SHA = "a".repeat(64);

describe("isTrustedUpdateApkUrl", () => {
  it("accepts the pinned Pages location and public GitHub release assets", () => {
    expect(isTrustedUpdateApkUrl(GOOD_URL)).toBe(true);
    expect(
      isTrustedUpdateApkUrl("https://github.com/unhngd-dot/Ai/releases/download/v1.2.0/doraemon-v1.2.0.apk"),
    ).toBe(true);
    expect(
      isTrustedUpdateApkUrl("https://github.com/unhngd-dot/doraemon-releases/releases/download/v1.2.0/app.apk"),
    ).toBe(true);
  });

  it("rejects everything else", () => {
    expect(isTrustedUpdateApkUrl("http://unhngd-dot.github.io/doraemon/app.apk")).toBe(false);
    expect(isTrustedUpdateApkUrl("https://evil.example/doraemon/app.apk")).toBe(false);
    expect(isTrustedUpdateApkUrl("https://unhngd-dot.github.io/other/app.apk")).toBe(false);
    expect(isTrustedUpdateApkUrl("https://github.com/someone-else/repo/releases/download/v1/app.apk")).toBe(false);
    expect(isTrustedUpdateApkUrl("https://unhngd-dot.github.io/doraemon/notes.txt")).toBe(false);
    expect(isTrustedUpdateApkUrl("not a url")).toBe(false);
  });
});

describe("parseUpdateManifest", () => {
  it("parses a well-formed manifest", () => {
    const parsed = parseUpdateManifest({
      version: "v1.2.0",
      notes: "fixes",
      publishedAt: "2026-12-31T00:00:00Z",
      apk: { url: GOOD_URL, sha256: GOOD_SHA.toUpperCase(), size: 1234 },
    });
    expect(parsed?.version).toBe("1.2.0");
    expect(parsed?.apk.sha256).toBe(GOOD_SHA);
    expect(parsed?.apk.size).toBe(1234);
    expect(toAvailableUpdate(parsed!).apkUrl).toBe(GOOD_URL);
  });

  it("rejects untrusted APK URLs, malformed versions and bad digests", () => {
    expect(parseUpdateManifest({ version: "1.2.0", apk: { url: "https://evil.example/x.apk" } })).toBeNull();
    expect(parseUpdateManifest({ version: "latest", apk: { url: GOOD_URL } })).toBeNull();
    expect(parseUpdateManifest({ version: "1.2.0", apk: { url: GOOD_URL, sha256: "xyz" } })).toBeNull();
    expect(parseUpdateManifest({ version: "1.2.0" })).toBeNull();
    expect(parseUpdateManifest(null)).toBeNull();
    expect(parseUpdateManifest("nope")).toBeNull();
  });

  it("tolerates missing optional fields", () => {
    const parsed = parseUpdateManifest({ version: "1.2.0", apk: { url: GOOD_URL } });
    expect(parsed?.notes).toBe("");
    expect(parsed?.apk.sha256).toBeUndefined();
    expect(parsed?.apk.size).toBeUndefined();
  });
});
