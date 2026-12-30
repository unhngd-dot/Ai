import { describe, expect, it } from "vitest";
import { previewMode, IS_DORAEMON_APP_PREVIEW } from "./previewMode";

describe("explicit Doraemon preview routes", () => {
  it("keeps normal app launches out of preview mode", () => {
    for (const search of ["", "?app", "?demo=other", "?doraemon=true"]) expect(previewMode(search)).toBeNull();
    expect(IS_DORAEMON_APP_PREVIEW).toBe(false);
  });
  it("distinguishes the animation studio from the integrated app", () => {
    expect(previewMode("?demo=doraemon")).toBe("studio");
    expect(previewMode("?demo=doraemon-app")).toBe("app");
    expect(previewMode("?other=1&demo=doraemon-app")).toBe("app");
  });
});
