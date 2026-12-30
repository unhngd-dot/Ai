/**
 * A small, dependency-free fixed-window rate limiter.
 *
 * Auth endpoints are the ones worth protecting: scrypt makes password hashing
 * expensive, which also makes an unthrottled login endpoint a cheap way to burn
 * the server's CPU. Keys are per-IP by default; pass `key` to bucket on
 * something else (for example an account id after authentication).
 */

/**
 * @param {object} [options]
 * @param {number} [options.windowMs] length of the window, in milliseconds
 * @param {number} [options.max] requests allowed per key per window
 * @param {(req: any) => string} [options.key] bucket key for a request
 * @param {string} [options.message] error body when the limit is hit
 */
export function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 12, key, message } = {}) {
  /** @type {Map<string, { count: number, reset: number }>} */
  const buckets = new Map();
  const bucketKey = key || ((req) => String(req.ip || req.socket?.remoteAddress || "unknown"));
  let lastSweep = 0;

  // Drop expired buckets now and then so a long-running server cannot grow the
  // map without bound (one bucket per IP that ever hit the route).
  const sweep = (now) => {
    if (now - lastSweep < windowMs) return;
    lastSweep = now;
    for (const [id, bucket] of buckets) if (bucket.reset <= now) buckets.delete(id);
  };

  return function rateLimit(req, res, next) {
    const now = Date.now();
    sweep(now);

    const id = bucketKey(req);
    let bucket = buckets.get(id);
    if (!bucket || bucket.reset <= now) {
      bucket = { count: 0, reset: now + windowMs };
      buckets.set(id, bucket);
    }
    bucket.count += 1;

    const remaining = Math.max(0, max - bucket.count);
    const retryAfter = Math.max(1, Math.ceil((bucket.reset - now) / 1000));
    if (typeof res.setHeader === "function") {
      res.setHeader("RateLimit-Limit", String(max));
      res.setHeader("RateLimit-Remaining", String(remaining));
      res.setHeader("RateLimit-Reset", String(retryAfter));
      if (remaining === 0) res.setHeader("Retry-After", String(retryAfter));
    }

    if (bucket.count > max) {
      res.status(429).json({
        error: message || `Too many attempts. Try again in ${retryAfter} seconds.`,
      });
      return;
    }
    next();
  };
}
