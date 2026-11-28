import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("rateLimit", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("limits per key within the window", async () => {
    const { rateLimit } = await import("./rate-limit");
    expect(rateLimit("a", 2, 1000)).toBe(true);
    expect(rateLimit("a", 2, 1000)).toBe(true);
    expect(rateLimit("a", 2, 1000)).toBe(false);
    expect(rateLimit("b", 2, 1000)).toBe(true);
    vi.advanceTimersByTime(1001);
    expect(rateLimit("a", 2, 1000)).toBe(true);
  });

  it("never holds more than MAX_BUCKETS keys and keeps recently used ones", async () => {
    const { rateLimit, rateLimitBucketCount, MAX_BUCKETS } = await import("./rate-limit");
    expect(rateLimit("victim", 1, 60_000)).toBe(true);
    for (let i = 0; i < MAX_BUCKETS + 100; i++) {
      rateLimit(`flood:${i}`, 1, 60_000);
      if (i % 1000 === 0) rateLimit("victim", 1, 60_000);
    }
    expect(rateLimitBucketCount()).toBeLessThanOrEqual(MAX_BUCKETS);
    expect(rateLimit("victim", 1, 60_000)).toBe(false);
  });

  it("sweeps expired buckets on a timer, not per call", async () => {
    const { rateLimit, rateLimitBucketCount } = await import("./rate-limit");
    for (let i = 0; i < 100; i++) rateLimit(`k:${i}`, 1, 1000);
    expect(rateLimitBucketCount()).toBe(100);
    vi.advanceTimersByTime(61_000);
    expect(rateLimitBucketCount()).toBe(0);
  });
});
