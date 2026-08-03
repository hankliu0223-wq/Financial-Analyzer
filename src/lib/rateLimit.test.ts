import { beforeEach, describe, expect, it } from 'vitest';
import { anonymizeRateLimitKey, checkRateLimit, resetRateLimitsForTests } from './rateLimit';

describe('rate limiter', () => {
  beforeEach(() => resetRateLimitsForTests());

  it('does not retain the raw identifier and enforces the fixed window', () => {
    expect(anonymizeRateLimitKey('sk-ant-secret')).not.toContain('sk-ant-secret');
    expect(checkRateLimit('test', 'client-a', { limit: 2, windowMs: 1000, now: 0 }).allowed).toBe(true);
    expect(checkRateLimit('test', 'client-a', { limit: 2, windowMs: 1000, now: 1 }).allowed).toBe(true);
    const denied = checkRateLimit('test', 'client-a', { limit: 2, windowMs: 1000, now: 2 });
    expect(denied.allowed).toBe(false);
    expect(denied.remaining).toBe(0);
    expect(checkRateLimit('test', 'client-a', { limit: 2, windowMs: 1000, now: 1000 }).allowed).toBe(true);
  });

  it('uses separate buckets for scopes and identifiers', () => {
    checkRateLimit('ip', 'same', { limit: 1, windowMs: 1000, now: 0 });
    expect(checkRateLimit('key', 'same', { limit: 1, windowMs: 1000, now: 1 }).allowed).toBe(true);
    expect(checkRateLimit('ip', 'different', { limit: 1, windowMs: 1000, now: 1 }).allowed).toBe(true);
  });
});

