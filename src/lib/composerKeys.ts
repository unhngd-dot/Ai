/**
 * Keyboard contract for the composer.
 *
 * Enter inserts a newline — prompts are often written in paragraphs, and losing
 * the draft to an accidental Enter is the fastest way to annoy someone. Sending
 * is deliberate: ⌘/Ctrl + Enter, or the send button.
 */
export interface ComposerKeyEvent {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
}

export function isSendShortcut(e: ComposerKeyEvent): boolean {
  if (e.key !== "Enter") return false;
  if (e.isComposing) return false;
  if (!e.metaKey && !e.ctrlKey) return false;
  return !e.altKey;
}

export function isNewlineKey(e: ComposerKeyEvent): boolean {
  return e.key === "Enter" && !isSendShortcut(e) && !e.isComposing;
}

/** ⌘ on Apple hardware, Ctrl everywhere else — for the hint under the editor. */
export function sendShortcutLabel(isMac: boolean): string {
  return isMac ? "⌘ + Enter to send" : "Ctrl + Enter to send";
}

export function isMacPlatform(userAgent: string | undefined): boolean {
  if (!userAgent) return false;
  return /Mac|iPhone|iPad|iPod/i.test(userAgent);
}
