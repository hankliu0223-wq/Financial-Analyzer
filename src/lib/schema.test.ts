import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { describe, expect, it } from 'vitest';
import { ReportExtractionSchema } from './schema';

const base = {
  companyInfo: {
    name: '公司', period: '2026', periodStart: '', periodEnd: '', currencyCode: 'TWD', currencyName: '新台幣',
    amountUnit: 'millions', amountScale: 1_000_000, reportType: '年報', quartersReported: 4,
    industryType: 'manufacturing', isFinancialInstitution: false,
  },
  auditOpinion: { type: '無保留意見', keyAuditMatters: [], goingConcern: false, goingConcernDetails: '', sources: [] },
  facts: [], normalizationAdjustments: [], redFlags: [], executiveSummary: '', detailedAnalysis: '',
  qualitativeSignals: [], extractionWarnings: [],
};

describe('ReportExtractionSchema', () => {
  it('can be compiled into the Anthropic structured-output format', () => {
    const format = zodOutputFormat(ReportExtractionSchema);
    expect(format.type).toBe('json_schema');
    expect(format.schema).toBeTypeOf('object');
  });

  it('rejects unit mismatches, duplicate facts and non-actual share counts', () => {
    const invalid = {
      ...base,
      companyInfo: { ...base.companyInfo, amountScale: 1_000 },
      facts: [
        { key: 'sharesOutstanding', period: 'current', value: 10.5, source: { page: 1, section: '權益', excerpt: '10.5 千股' } },
        { key: 'sharesOutstanding', period: 'current', value: 10.5, source: { page: 1, section: '權益', excerpt: '10.5 千股' } },
      ],
    };
    const result = ReportExtractionSchema.safeParse(invalid);
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map(issue => issue.message).join(' ');
      expect(messages).toContain('amountScale');
      expect(messages).toContain('Duplicate fact');
      expect(messages).toContain('positive actual share count');
    }
  });
});

