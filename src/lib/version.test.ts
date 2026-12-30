import { describe, expect, it } from "vitest";
import { formatAppVersion, isNewerVersion, normalizeVersion } from "./version";

describe("rebranded version compatibility", () => {
  it("accepts old Miko labels, new Doraemon labels, and normal release tags", () => {
    for (const version of ["miko-v1.1.0", "doraemon-v1.1.0", "v1.1.0", "1.1.0"]) {
      expect(normalizeVersion(version)).toBe("1.1.0");
      expect(formatAppVersion(version)).toBe("doraemon-v1.1.0");
    }
  });
  it("continues updating older installations across the rebrand", () => {
    expect(isNewerVersion("v1.1.0", "miko-v1.0.9")).toBe(true);
    expect(isNewerVersion("doraemon-v1.1.0", "1.1.0")).toBe(false);
  });
});
