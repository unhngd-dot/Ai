import { describe, expect, it } from "vitest";
import { isMacPlatform, isNewlineKey, isSendShortcut, sendShortcutLabel } from "./composerKeys";

describe("composer keys", () => {
  it("sends only with a modifier", () => {
    expect(isSendShortcut({ key: "Enter" })).toBe(false);
    expect(isSendShortcut({ key: "Enter", shiftKey: true })).toBe(false);
    expect(isSendShortcut({ key: "Enter", metaKey: true })).toBe(true);
    expect(isSendShortcut({ key: "Enter", ctrlKey: true })).toBe(true);
    expect(isSendShortcut({ key: "Enter", ctrlKey: true, altKey: true })).toBe(false);
  });

  it("never sends while an IME is composing", () => {
    expect(isSendShortcut({ key: "Enter", ctrlKey: true, isComposing: true })).toBe(false);
  });

  it("treats a bare Enter as a new line", () => {
    expect(isNewlineKey({ key: "Enter" })).toBe(true);
    expect(isNewlineKey({ key: "Enter", metaKey: true })).toBe(false);
    expect(isNewlineKey({ key: "a" })).toBe(false);
  });

  it("labels the shortcut per platform", () => {
    expect(isMacPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)")).toBe(true);
    expect(isMacPlatform("Mozilla/5.0 (Linux; Android 14)")).toBe(false);
    expect(sendShortcutLabel(true)).toContain("⌘");
    expect(sendShortcutLabel(false)).toContain("Ctrl");
  });
});
