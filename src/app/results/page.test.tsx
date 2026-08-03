import { describe, expect, it } from 'vitest';
import { buildFinancialAnalysis } from '@/lib/calculations';
import { ReportExtractionSchema } from '@/lib/schema';
import { generateHtmlForPdf, generateMarkdownReport } from './page';

function maliciousAnalysis() {
  return buildFinancialAnalysis(ReportExtractionSchema.parse({
    companyInfo: {
      name: '<img src=x onerror="alert(1)">',
      period: '2026',
      periodStart: '2026-01-01',
      periodEnd: '2026-12-31',
      currencyCode: 'TWD',
      currencyName: '新台幣',
      amountUnit: 'millions',
      amountScale: 1_000_000,
      reportType: '年報',
      quartersReported: 4,
      industryType: 'unknown',
      isFinancialInstitution: false,
    },
    auditOpinion: {
      type: '無保留意見',
      keyAuditMatters: [],
      goingConcern: false,
      goingConcernDetails: '',
      sources: [],
    },
    facts: [
      { key: 'revenue', period: 'current', value: 100, source: { page: 5, section: '損益表', excerpt: '營業收入 100' } },
      { key: 'grossProfit', period: 'current', value: 35, source: { page: 5, section: '損益表', excerpt: '營業毛利 35' } },
    ],
    normalizationAdjustments: [],
    redFlags: [],
    executiveSummary: '<svg onload="alert(2)">摘要</svg>',
    detailedAnalysis: '<script>alert(3)</script>',
    qualitativeSignals: [],
    extractionWarnings: [],
  }));
}

describe('report export escaping', () => {
  it('escapes AI/PDF-controlled content before assigning PDF HTML', () => {
    const html = generateHtmlForPdf(maliciousAnalysis());
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<svg onload=');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;img');
    expect(html).toContain('&lt;script&gt;');
  });

  it('disables raw HTML in Markdown exports', () => {
    const markdown = generateMarkdownReport(maliciousAnalysis());
    expect(markdown).not.toContain('<script>');
    expect(markdown).toContain('&lt;script>');
    expect(markdown).toContain('| 毛利率 | 35.0% |');
  });
});
