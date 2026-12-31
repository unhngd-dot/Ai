import type { MemoryItem } from "./types";

const DAY_MS = 86400_000;

/**
 * Spaced-repetition scheduling for one review outcome (pure).
 *
 * Success ladder: first success re-tests in 1 day, second in 4 days,
 * then the interval grows ×2.5 each time. A miss re-tests in half a day
 * and never settles the item. Mirrors the server-side scheduler in
 * server/index.js — keep the two in sync.
 */
export function scheduleReview(item: MemoryItem, ok: boolean, now: number): Partial<MemoryItem> {
  const days = ok ? (item.reviews === 0 ? 1 : item.reviews === 1 ? 4 : Math.round((item.intervalDays ?? 1) * 2.5)) : 0.5;
  return {
    reviews: item.reviews + 1,
    lastReview: now,
    intervalDays: days,
    nextReview: now + days * DAY_MS,
    settled: ok,
    kind: ok ? "known" : item.kind,
  };
}
