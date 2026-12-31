import { describe, expect, it } from "vitest";
import { scheduleReview } from "./memoryReview";
import type { MemoryItem } from "./types";

const base: MemoryItem = {
  id: "m1",
  kind: "gap",
  text: "limits",
  source: "student",
  createdAt: 0,
  reviews: 0,
};

describe("scheduleReview", () => {
  const now = 1_000_000_000;

  it("first success: re-test in 1 day, settle as known", () => {
    const next = scheduleReview(base, true, now);
    expect(next.reviews).toBe(1);
    expect(next.intervalDays).toBe(1);
    expect(next.nextReview).toBe(now + 86400_000);
    expect(next.settled).toBe(true);
    expect(next.kind).toBe("known");
    expect(next.lastReview).toBe(now);
  });

  it("second success: re-test in 4 days", () => {
    expect(scheduleReview({ ...base, reviews: 1 }, true, now).intervalDays).toBe(4);
  });

  it("later successes grow the interval ×2.5", () => {
    expect(scheduleReview({ ...base, reviews: 2, intervalDays: 4 }, true, now).intervalDays).toBe(10);
    expect(scheduleReview({ ...base, reviews: 5, intervalDays: 10 }, true, now).intervalDays).toBe(25);
  });

  it("a miss re-tests in half a day and keeps the kind", () => {
    const next = scheduleReview({ ...base, reviews: 3, intervalDays: 9 }, false, now);
    expect(next.intervalDays).toBe(0.5);
    expect(next.nextReview).toBe(now + 0.5 * 86400_000);
    expect(next.settled).toBe(false);
    expect(next.kind).toBe("gap");
  });
});
