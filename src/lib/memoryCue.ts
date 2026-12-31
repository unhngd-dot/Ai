import type { MemoryKind } from "./types";

export interface MemoryCue {
  kind: MemoryKind;
  /** The exact sentence that triggered the cue — what gets logged. */
  text: string;
}

/**
 * Detects statements worth remembering from a chat message.
 *
 * Heuristics, kept deliberately conservative:
 * - matching is sentence-scoped, and the matched sentence (not the whole
 *   message) becomes the memory text;
 * - quoted speech ("my friend said \"I'm lost\"") is stripped first so
 *   other people's words are never logged about the student;
 * - negated gaps ("I'm not lost anymore") log as known, not as a gap;
 * - only first-person, statement-shaped cues match, so plain questions
 *   ("Can you explain recursion?") never log.
 *
 * Auto-detected items are stored with source "auto" and tagged in the
 * Memory tab so the student can edit or delete them.
 */

const GAP =
  /\bi'?m (?:lost|stuck|confused|struggling|blanking)\b|\bi don'?t (?:get|understand|follow|see why)\b|\bi have no idea\b|\bno idea\b|\bcan'?t wrap my head\b|\b(?:confusing|confused) me\b|\bi'?m not (?:getting|following)\b|\bnothing (?:makes sense|clicks)\b|\bwent over my head\b|\bi'?m struggling\b/;

const NEGATED_GAP = /\b(?:not|never|no longer) (?:lost|stuck|confused)\b|\bno longer (?:lost|stuck|confused)\b/;

const KNOWN =
  /\bi already know\b|\bi remember\b|\bwe (?:covered|learned|did|went over)\b|\bi'?ve (?:done|seen|learned|studied) (?:this|that|it)\b|\bi know (?:this|that|how|why|the answer)\b|\bthis is (?:easy for me|familiar|old hat|second nature)\b/;

const PREFERENCE =
  /\bi prefer\b|\bprefer (?:it|when|learning|examples?|analog\w*|diagrams?|step-by-step)\b|\bi (?:love|hate|enjoy|dislike)\b[^.!?]*\b(?:analog\w*|examples?|diagrams?|equations?|theory|proofs?|long explanations?)\b|\b(?:hands-on|visual|example-first) learner\b|\bmore of a (?:visual|hands-on|example) (?:learner|person)\b/;

const GOAL =
  /\bmy (?:exam|test|quiz|deadline|interview)\b|\b(?:exam|test|quiz|interview) (?:is|starts|on) \b|\bi need to pass\b|\bmy goal is\b|\bi'?m preparing (?:for|to)\b|\bcounts? (?:for|towards?) \d+\s*(?:%|percent)\b/;

const TERM =
  /\bmy (?:course|lecturer|professor|teacher|tutor|textbook|notes?|syllabus|class|school|university|college)\b|\bin (?:lecture|class)\b|\bthe (?:notes|textbook|course|syllabus) (?:say|says|call|use|define)/;

function stripQuotes(text: string): string {
  return text
    .replace(/“[^”]*”/g, " ")
    .replace(/"[^"]*"/g, " ")
    .replace(/`[^`]*`/g, " ");
}

function sentences(text: string): string[] {
  return (text.match(/[^.!?\n]+(?:[.!?]+)?/g) ?? [])
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);
}

/** Returns the first memory cue in the message, or null when nothing matches. */
export function detectMemoryCue(message: string, topic?: string): MemoryCue | null {
  const cleaned = stripQuotes(message);
  for (const sentence of sentences(cleaned)) {
    const low = sentence.toLowerCase();
    if (NEGATED_GAP.test(low)) return { kind: "known", text: cap(sentence) };
    if (GAP.test(low)) {
      const text = cap(sentence);
      return { kind: "gap", text: topic ? `${topic}: ${text}` : text };
    }
    if (KNOWN.test(low)) return { kind: "known", text: cap(sentence) };
    if (PREFERENCE.test(low)) return { kind: "preference", text: cap(sentence) };
    if (GOAL.test(low)) return { kind: "goal", text: cap(sentence) };
    if (TERM.test(low)) return { kind: "term", text: cap(sentence) };
  }
  return null;
}

function cap(text: string): string {
  const t = text.trim();
  return t.length > 200 ? `${t.slice(0, 197)}…` : t;
}
