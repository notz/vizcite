import "server-only";

type Bucket = { hits: number[]; windowMs: number };
// Map keeps insertion order; every call re-inserts its key, so the first key is the least recently used.
const buckets = new Map<string, Bucket>();

/** Hard cap so attacker-chosen keys cannot grow the map without bound. */
export const MAX_BUCKETS = 50_000;
const SWEEP_INTERVAL_MS = 60_000;

/** Drops buckets whose window has fully expired. */
export function sweepRateLimits(now = Date.now()): void {
  for (const [k, b] of buckets) if (!b.hits.some((t) => now - t < b.windowMs)) buckets.delete(k);
}

export function rateLimitBucketCount(): number {
  return buckets.size;
}

setInterval(sweepRateLimits, SWEEP_INTERVAL_MS).unref();

/**
 * Sliding-window in-memory rate limiter (single instance deployment: counters are per process and reset on restart; move them into Postgres before running replicas).
 * Returns true when the call is allowed.
 */
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { hits: [], windowMs };
  bucket.windowMs = windowMs;
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);
  buckets.delete(key);
  buckets.set(key, bucket);
  // Over the cap: evict the least recently used bucket (O(1)); a flood can only reset other callers' counters, not grow memory.
  if (buckets.size > MAX_BUCKETS) buckets.delete(buckets.keys().next().value!);
  if (bucket.hits.length >= limit) return false;
  bucket.hits.push(now);
  return true;
}
