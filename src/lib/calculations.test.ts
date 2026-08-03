import { describe, expect, it } from 'vitest';
import { buildFinancialAnalysis } from './calculations';
import { FinancialAnalysisSchema, ReportExtractionSchema } from './schema';
import type { FactPeriod, FinancialFactKey, ReportExtraction } from './types';

const source = { page: 10, section: '合併財務報表', excerpt: '測試用財務數字' };

function extractionFixture(): ReportExtraction {
  const facts: ReportExtraction['facts'] = [];
  const add = (key: FinancialFactKey, value: number, period: FactPeriod = 'current') => {
    facts.push({ key, value, period, source });
  };

  add('revenue', 1000); add('revenue', 900, 'priorComparable');
  add('grossProfit', 400); add('grossProfit', 330, 'priorComparable');
  add('costOfGoodsSold', 600); add('costOfGoodsSold', 570, 'priorComparable');
  add('ebit', 150); add('ebit', 120, 'priorComparable');
  add('ebitda', 200); add('depreciationAmortization', 50);
  add('netIncome', 100); add('netIncome', 80, 'priorComparable');
  add('netIncomeAttributable', 90); add('cfo', 120); add('capex', 60);
  add('totalAssets', 2000); add('totalAssets', 1800, 'opening'); add('totalAssets', 1900, 'priorComparable');
  add('totalEquity', 1000); add('totalEquity', 900, 'opening');
  add('totalLiabilities', 1000); add('currentAssets', 800); add('currentAssets', 750, 'priorComparable');
  add('currentLiabilities', 400); add('currentLiabilities', 420, 'priorComparable');
  add('inventory', 200); add('inventory', 180, 'opening'); add('inventory', 190, 'priorComparable');
  add('cash', 150); add('cash', 120, 'opening'); add('shortTermInvestments', 50);
  add('interestBearingDebt', 500); add('interestBearingDebt', 450, 'opening');
  add('longTermDebt', 350); add('longTermDebt', 380, 'priorComparable'); add('interestExpense', 25);
  add('accountsReceivable', 250); add('accountsReceivable', 200, 'opening'); add('accountsReceivable', 220, 'priorComparable');
  add('accountsPayable', 180); add('accountsPayable', 160, 'opening');
  add('ppeNet', 900); add('ppeNet', 850, 'priorComparable');
  add('depreciationExpense', 50); add('depreciationExpense', 45, 'priorComparable');
  add('sgaExpense', 100); add('sgaExpense', 90, 'priorComparable');
  add('retainedEarnings', 500); add('marketValueEquity', 2500);
  add('sharesOutstanding', 100_000_000); add('sharesOutstanding', 100_000_000, 'priorComparable');
  add('weightedAverageShares', 100_000_000); add('eps', 0.9); add('taxExpense', 30); add('pretaxIncome', 130);

  return ReportExtractionSchema.parse({
    companyInfo: {
      name: '測試公司', period: '2026年前二季', periodStart: '2026-01-01', periodEnd: '2026-06-30',
      currencyCode: 'TWD', currencyName: '新台幣', amountUnit: 'millions', amountScale: 1_000_000,
      reportType: '季報', quartersReported: 2, industryType: 'manufacturing', isFinancialInstitution: false,
    },
    auditOpinion: { type: '無保留意見', keyAuditMatters: [], goingConcern: false, goingConcernDetails: '', sources: [source] },
    facts,
    normalizationAdjustments: [],
    redFlags: [],
    executiveSummary: '營運維持穩定。',
    detailedAnalysis: '本段只包含質化分析。',
    qualitativeSignals: [],
    extractionWarnings: [],
  });
}

describe('buildFinancialAnalysis', () => {
  it('uses source facts to calculate ratios, annualization and unit-safe target prices', () => {
    const analysis = buildFinancialAnalysis(extractionFixture());

    expect(FinancialAnalysisSchema.safeParse(analysis).success).toBe(true);
    expect(analysis.ratios.profitability.grossMargin).toBeCloseTo(0.4);
    expect(analysis.ratios.profitability.roe).toBeCloseTo(200 / 950);
    expect(analysis.ratios.cashFlow.fcf).toBe(60);
    expect(analysis.ratios.leverage.netDebtEbitda).toBeCloseTo(0.75);
    expect(analysis.calculationAudit.annualizationFactor).toBe(2);
    expect(analysis.companyInfo.currency).toBe('新台幣百萬元');
    expect(analysis.companyInfo.perShareCurrency).toBe('新台幣');

    const target = analysis.scenarios.investment.targetPriceRange!;
    expect(target.methods.map((method) => method.method)).toEqual(['P/E', 'EV/EBITDA', 'P/B']);
    expect(target.methods.find((method) => method.method === 'EV/EBITDA')?.base).toBeCloseTo(29);
    expect(target.base).toBeCloseTo((28.8 + 29 + 15) / 3);
    expect(target.annualizationNote).toContain('Q3–Q4');
    expect(target.annualizationNote).not.toContain('僅 Q4');
    expect(analysis.riskScores.beneishMScore).not.toBeNull();
    expect(analysis.riskScores.altmanZScore).not.toBeNull();
    expect(analysis.riskScores.piotroskiFScore).toBe(9);
  });

  it('returns N/A instead of inventing unavailable risk scores and ratios', () => {
    const fixture = extractionFixture();
    fixture.facts = fixture.facts.filter((fact) => ['revenue', 'netIncome'].includes(fact.key) && fact.period === 'current');
    const analysis = buildFinancialAnalysis(fixture);

    expect(analysis.ratios.profitability.grossMargin).toBeNull();
    expect(analysis.ratios.profitability.roe).toBeNull();
    expect(analysis.riskScores.beneishMScore).toBeNull();
    expect(analysis.riskScores.altmanZScore).toBeNull();
    expect(analysis.riskScores.piotroskiFScore).toBeNull();
    expect(analysis.scenarios.credit.riskLevel).toBe('unknown');
  });

  it('keeps PDF page evidence and records every deterministic formula', () => {
    const analysis = buildFinancialAnalysis(extractionFixture());
    const grossMargin = analysis.calculationAudit.metrics.find((metric) => metric.metric === 'grossMargin');

    expect(analysis.sourceFacts[0].source.page).toBe(10);
    expect(grossMargin?.formula).toBe('毛利 ÷ 營收');
    expect(grossMargin?.sourceFactKeys).toEqual(['current.grossProfit', 'current.revenue']);
  });

  it('uses period-specific forecast language and applies signed normalization adjustments', () => {
    const fixture = extractionFixture();
    fixture.companyInfo.quartersReported = 1;
    fixture.companyInfo.periodEnd = '2026-03-31';
    fixture.normalizationAdjustments = [{
      metric: 'both', amount: -20, reason: '排除一次性處分利益', source,
    }];
    const analysis = buildFinancialAnalysis(fixture);

    expect(analysis.calculationAudit.annualizationFactor).toBe(4);
    expect(analysis.scenarios.investment.normalizedEbit).toBe(130);
    expect(analysis.scenarios.investment.normalizedEbitda).toBe(180);
    expect(analysis.scenarios.investment.targetPriceRange?.annualizedEbitda).toBe(720);
    expect(analysis.scenarios.investment.targetPriceRange?.annualizationNote).toContain('Q2–Q4');
  });

  it('disables inapplicable models for financial institutions and unknown amount units', () => {
    const financialFixture = extractionFixture();
    financialFixture.companyInfo.industryType = 'financial';
    financialFixture.companyInfo.isFinancialInstitution = true;
    const financial = buildFinancialAnalysis(financialFixture);
    expect(financial.riskScores.altmanZScore).toBeNull();
    expect(financial.scenarios.credit.riskLevel).toBe('unknown');
    expect(financial.scenarios.investment.targetPriceRange?.methods.some(method => method.method === 'EV/EBITDA')).toBe(false);

    const unknownUnitFixture = extractionFixture();
    unknownUnitFixture.companyInfo.amountUnit = 'unknown';
    unknownUnitFixture.companyInfo.amountScale = 1;
    const unknownUnit = buildFinancialAnalysis(unknownUnitFixture);
    expect(unknownUnit.scenarios.investment.targetPriceRange?.methods.map(method => method.method)).toEqual(['P/E']);
    expect(unknownUnit.scenarios.investment.targetPriceRange?.warnings.join(' ')).toContain('amountScale');
  });

  it('reports accounting identity differences instead of silently accepting conflicts', () => {
    const fixture = extractionFixture();
    const grossProfit = fixture.facts.find(fact => fact.key === 'grossProfit' && fact.period === 'current');
    if (!grossProfit) throw new Error('fixture is missing gross profit');
    grossProfit.value = 500;
    const analysis = buildFinancialAnalysis(fixture);
    expect(analysis.calculationAudit.warnings.join(' ')).toContain('毛利與「營收−營業成本」交叉核對差異');
  });
});
