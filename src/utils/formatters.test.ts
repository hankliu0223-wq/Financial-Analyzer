import { describe, expect, it } from 'vitest';
import { escapeHtml, formatPercent, sanitizeFilename } from './formatters';

describe('safe formatting', () => {
  it('formats decimal ratios as percentages', () => {
    expect(formatPercent(0.35)).toBe('35.0%');
  });

  it('escapes every executable HTML delimiter used by PDF export', () => {
    const malicious = `<img src=x onerror="alert('x')">&`;
    const escaped = escapeHtml(malicious);
    expect(escaped).not.toContain('<img');
    expect(escaped).not.toContain('onerror="');
    expect(escaped).toBe('&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;');
  });

  it('removes path and control characters from report filenames', () => {
    expect(sanitizeFilename('../公司:2026/Q2')).toBe('.._公司_2026_Q2');
  });
});

