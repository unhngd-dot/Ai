/**
 * Reading structure out of the tutor's prose so the interface can react to it:
 * whether it is waiting on the student, and whether it set practice problems.
 */

/** Strips markdown emphasis and LaTeX delimiters from a question for display. */
function clean(s: string) {
  return s
    .replace(/\s+/g, " ")
    .replace(/\*\*|__|`|\$/g, "")
    .replace(/^[\s>:•\-–—]+/, "")
    .replace(/[\s>]+$/, "")
    .trim();
}

/**
 * Finds the question the tutor is currently waiting on.
 * Returns null when the turn was pure explanation with no check.
 */
export function checkpointOf(text: string): string | null {
  if (!text || text.trim().length < 30) return null;

  // Preferred: an explicit [!check] callout, last one wins. Group 1 is the line
  // beside the tag, group 2 is the quoted body beneath it. The prompt asks for
  // the question on the tag line and the reason below it, but models sometimes
  // swap them, so take whichever line actually reads as a question.
  const blocks = [...text.matchAll(/\[!check\]([^\n]*)\n?([\s\S]*?)(?=\n> \[!|\n\n(?!\n?>)|$)/gi)];
  for (let i = blocks.length - 1; i >= 0; i--) {
    const title = clean(blocks[i][1]);
    const body = clean(blocks[i][2]);
    const q = title.includes("?") ? title : body.includes("?") ? body : title || body;
    if (q) return q;
  }

  // Fallback: a bare question mark in the closing lines, but only if the turn
  // was substantial — a one-line "does that make sense?" is not a real check.
  const tail = text.trim().split("\n").slice(-3).join(" ");
  const m = /([^.!?]*\?)/g.exec(tail);
  if (m) {
    const q = clean(m[1]);
    if (q.length > 22 && text.trim().length > 400) return q;
  }
  return null;
}

/**
 * Pulls a numbered problem list out of a reply, so "send these to the board"
 * can turn prose into practice items.
 */
export function extractProblems(text: string): { text: string; tier: number }[] {
  const slice = /practice problem[\s\S]*$/i.exec(text)?.[0];
  if (!slice) return [];
  const seen: { text: string; tier: number }[] = [];
  const re = /^\s*(?:\*\*)?(\d+)[.)\*:]*\s*(.+)$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(slice))) {
    const tier = Math.min(3, Math.max(1, parseInt(m[1], 10) || 1));
    // stop at the next number so multi-line problems stay whole
    let body = m[2];
    const next = slice.indexOf(`${parseInt(m[1], 10) + 1}.`, m.index);
    if (next > m.index) body = slice.slice(m.index + m[0].length - body.length, next).replace(/^\s*\d+[.)\*:]*\s*/, "");
    const c = clean(body);
    if (c.length > 14 && !seen.some((x) => x.text === c)) seen.push({ text: c, tier });
  }
  return seen.slice(0, 5);
}
