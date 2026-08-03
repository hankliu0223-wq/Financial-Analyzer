import { createHash } from 'node:crypto';

interface RateLimitEntry {
  count: number;
  resetAt: number;
  lastSeen: number;
}

interface RateLimitOptions {
  limit: number;
  windowMs: number;
  now?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

const buckets = new Map<string, RateLimitEntry>();
const MAX_BUCKETS = 5_000;

export function anonymizeRateLimitKey(input: string): string {
  return createHash('sha256').update(input).digest('hex').slice(0, 24);
}

function prune(now: number) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now || now - entry.lastSeen > 24 * 60 * 60 * 1_000) buckets.delete(key);
  }
  if (buckets.size >= MAX_BUCKETS) {
    const oldest = [...buckets.entries()].sort((a, b) => a[1].lastSeen - b[1].lastSeen);
    for (const [key] of oldest.slice(0, Math.ceil(MAX_BUCKETS * 0.1))) buckets.delete(key);
  }
}

/**
 * Best-effort per-instance limiter. A distributed deployment should replace this
 * store with a shared KV/Redis implementation while keeping the same contract.
 */
export function checkRateLimit(scope: string, identifier: string, options: RateLimitOptions): RateLimitResult {
  const now = options.now ?? Date.now();
  prune(now);
  const key = `${scope}:${anonymizeRateLimitKey(identifier)}`;
  let entry = buckets.get(key);

  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + options.windowMs, lastSeen: now };
  }

  entry.lastSeen = now;
  const allowed = entry.count < options.limit;
  if (allowed) entry.count += 1;
  buckets.set(key, entry);

  return {
    allowed,
    limit: options.limit,
    remaining: Math.max(0, options.limit - entry.count),
    resetAt: entry.resetAt,
    retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1_000)),
  };
}

export function resetRateLimitsForTests() {
  buckets.clear();
}

