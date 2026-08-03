import { z } from 'zod';

export const SourceReferenceSchema = z.object({
  page: z.number().int().positive(),
  section: z.string().min(1).max(120),
  excerpt: z.string().min(1).max(200),
}).strict();

export const FinancialFactKeySchema = z.enum([
  'revenue',
  'grossProfit',
  'ebit',
  'ebitda',
  'depreciationAmortization',
  'netIncome',
  'netIncomeAttributable',
  'cfo',
  'capex',
  'totalAssets',
  'totalEquity',
  'equityAttributable',
  'totalLiabilities',
  'currentAssets',
  'currentLiabilities',
  'inventory',
  'cash',
  'shortTermInvestments',
  'interestBearingDebt',
  'longTermDebt',
  'interestExpense',
  'accountsReceivable',
  'accountsPayable',
  'costOfGoodsSold',
  'ppeNet',
  'depreciationExpense',
  'sgaExpense',
  'retainedEarnings',
  'marketValueEquity',
  'sharesOutstanding',
  'weightedAverageShares',
  'eps',
  'taxExpense',
  'pretaxIncome',
]);

export const FactPeriodSchema = z.enum(['current', 'opening', 'priorComparable']);

export const FinancialFactSchema = z.object({
  key: FinancialFactKeySchema,
  period: FactPeriodSchema,
  value: z.number().finite(),
  source: SourceReferenceSchema,
}).strict();

export const IndustryTypeSchema = z.enum([
  'manufacturing',
  'technology',
  'consumer',
  'healthcare',
  'utilities',
  'real-estate',
  'financial',
  'services',
  'other',
  'unknown',
]);

export const ReportExtractionSchema = z.object({
  companyInfo: z.object({
    name: z.string().min(1),
    period: z.string().min(1),
    periodStart: z.string(),
    periodEnd: z.string(),
    currencyCode: z.string().min(1),
    currencyName: z.string().min(1),
    amountUnit: z.enum(['units', 'thousands', 'millions', 'billions', 'unknown']),
    amountScale: z.number().positive(),
    reportType: z.enum(['年報', '季報']),
    quartersReported: z.number().int().min(0).max(4),
    industryType: IndustryTypeSchema,
    isFinancialInstitution: z.boolean(),
  }).strict(),
  auditOpinion: z.object({
    type: z.enum(['無保留意見', '保留意見', '否定意見', '無法表示意見', '不確定']),
    keyAuditMatters: z.array(z.object({
      description: z.string(),
      source: SourceReferenceSchema,
    }).strict()),
    goingConcern: z.boolean(),
    goingConcernDetails: z.string(),
    sources: z.array(SourceReferenceSchema),
  }).strict(),
  facts: z.array(FinancialFactSchema).max(200),
  normalizationAdjustments: z.array(z.object({
    metric: z.enum(['ebit-only', 'ebitda-only', 'both']),
    amount: z.number().finite(),
    reason: z.string(),
    source: SourceReferenceSchema,
  }).strict()),
  redFlags: z.array(z.object({
    severity: z.enum(['high', 'medium', 'low']),
    category: z.string(),
    description: z.string(),
    source: SourceReferenceSchema,
  }).strict()).max(12),
  executiveSummary: z.string().max(1_000),
  detailedAnalysis: z.string().max(4_000),
  qualitativeSignals: z.array(z.string().max(300)).max(20),
  extractionWarnings: z.array(z.string().max(500)).max(30),
}).strict().superRefine((data, context) => {
  const expectedScale = {
    units: 1,
    thousands: 1_000,
    millions: 1_000_000,
    billions: 1_000_000_000,
    unknown: 1,
  }[data.companyInfo.amountUnit];
  if (data.companyInfo.amountScale !== expectedScale) {
    context.addIssue({
      code: 'custom',
      path: ['companyInfo', 'amountScale'],
      message: `amountScale must be ${expectedScale} for ${data.companyInfo.amountUnit}`,
    });
  }
  if (data.companyInfo.reportType === '年報' && data.companyInfo.quartersReported !== 4) {
    context.addIssue({
      code: 'custom',
      path: ['companyInfo', 'quartersReported'],
      message: 'Annual reports must set quartersReported to 4',
    });
  }

  const seen = new Set<string>();
  const nonNegativeKeys = new Set([
    'capex', 'interestExpense', 'costOfGoodsSold', 'depreciationExpense',
    'depreciationAmortization', 'sharesOutstanding', 'weightedAverageShares',
    'marketValueEquity',
  ]);
  data.facts.forEach((fact, index) => {
    const id = `${fact.period}.${fact.key}`;
    if (seen.has(id)) {
      context.addIssue({ code: 'custom', path: ['facts', index], message: `Duplicate fact ${id}` });
    }
    seen.add(id);
    if (nonNegativeKeys.has(fact.key) && fact.value < 0) {
      context.addIssue({ code: 'custom', path: ['facts', index, 'value'], message: `${fact.key} must be non-negative` });
    }
    if ((fact.key === 'sharesOutstanding' || fact.key === 'weightedAverageShares') && (!Number.isInteger(fact.value) || fact.value <= 0)) {
      context.addIssue({ code: 'custom', path: ['facts', index, 'value'], message: `${fact.key} must be a positive actual share count` });
    }
  });
});

const NullableNumber = z.number().finite().nullable();

export const MetricAuditSchema = z.object({
  metric: z.string(),
  formula: z.string(),
  inputs: z.array(z.string()),
  value: NullableNumber,
  sourceFactKeys: z.array(z.string()),
}).strict();

export const CompanyInfoSchema = z.object({
  name: z.string(),
  period: z.string(),
  periodStart: z.string(),
  periodEnd: z.string(),
  currency: z.string(),
  currencyCode: z.string(),
  perShareCurrency: z.string(),
  amountUnit: z.string(),
  amountScale: z.number().positive(),
  reportType: z.enum(['年報', '季報']),
  quartersReported: z.number().int().min(0).max(4),
  industryType: IndustryTypeSchema,
  isFinancialInstitution: z.boolean(),
}).strict();

export const AuditOpinionSchema = z.object({
  type: z.enum(['無保留意見', '保留意見', '否定意見', '無法表示意見', '不確定']),
  keyAuditMatters: z.array(z.string()),
  goingConcern: z.boolean(),
  goingConcernDetails: z.string(),
  sources: z.array(SourceReferenceSchema),
}).strict();

export const FinancialRatiosSchema = z.object({
  profitability: z.object({
    grossMargin: NullableNumber,
    ebitMargin: NullableNumber,
    ebitdaMargin: NullableNumber,
    netMargin: NullableNumber,
    roa: NullableNumber,
    roe: NullableNumber,
    roic: NullableNumber,
  }).strict(),
  growth: z.object({ revenueGrowth: NullableNumber }).strict(),
  liquidity: z.object({ current: NullableNumber, quick: NullableNumber }).strict(),
  leverage: z.object({
    debtRatio: NullableNumber,
    netDebtEbitda: NullableNumber,
    interestCoverage: NullableNumber,
  }).strict(),
  efficiency: z.object({
    dso: NullableNumber,
    dio: NullableNumber,
    dpo: NullableNumber,
    ccc: NullableNumber,
  }).strict(),
  cashFlow: z.object({
    cfoToNetIncome: NullableNumber,
    fcf: NullableNumber,
  }).strict(),
}).strict();

export const DuPontAnalysisSchema = z.object({
  netMargin: NullableNumber,
  assetTurnover: NullableNumber,
  equityMultiplier: NullableNumber,
  roe: NullableNumber,
}).strict();

export const RedFlagSchema = z.object({
  severity: z.enum(['high', 'medium', 'low']),
  category: z.string(),
  description: z.string(),
  evidence: z.string(),
  source: SourceReferenceSchema,
}).strict();

export const RiskScoresSchema = z.object({
  beneishMScore: NullableNumber,
  beneishInterpretation: z.string(),
  beneishMethodology: z.string(),
  altmanZScore: NullableNumber,
  altmanInterpretation: z.string(),
  altmanMethodology: z.string(),
  piotroskiFScore: NullableNumber,
  piotroskiInterpretation: z.string(),
  piotroskiMethodology: z.string(),
}).strict();

export const TargetPriceRangeSchema = z.object({
  low: NullableNumber,
  base: NullableNumber,
  high: NullableNumber,
  eps: NullableNumber,
  annualizedEps: NullableNumber,
  annualizedEbitda: NullableNumber,
  bvps: NullableNumber,
  sharesOutstanding: NullableNumber,
  quartersReported: NullableNumber,
  isQuarterlyAnnualized: z.boolean(),
  annualizationNote: z.string(),
  methodology: z.string(),
  confidence: z.enum(['high', 'medium', 'low', 'unavailable']),
  warnings: z.array(z.string()),
  methods: z.array(z.object({
    method: z.string(),
    low: NullableNumber,
    base: NullableNumber,
    high: NullableNumber,
    assumptions: z.string(),
  }).strict()),
}).strict();

export const FinancialAnalysisSchema = z.object({
  schemaVersion: z.literal('2.0'),
  companyInfo: CompanyInfoSchema,
  auditOpinion: AuditOpinionSchema,
  keyFinancials: z.object({
    revenue: NullableNumber,
    revenuePrior: NullableNumber,
    grossProfit: NullableNumber,
    ebit: NullableNumber,
    ebitda: NullableNumber,
    netIncome: NullableNumber,
    cfo: NullableNumber,
    capex: NullableNumber,
    totalAssets: NullableNumber,
    totalEquity: NullableNumber,
    totalLiabilities: NullableNumber,
    interestBearingDebt: NullableNumber,
    cash: NullableNumber,
    interestExpense: NullableNumber,
  }).strict(),
  ratios: FinancialRatiosSchema,
  dupontAnalysis: DuPontAnalysisSchema,
  redFlags: z.array(RedFlagSchema),
  riskScores: RiskScoresSchema,
  scenarios: z.object({
    investment: z.object({
      normalizedEbit: NullableNumber,
      normalizedEbitda: NullableNumber,
      netDebt: NullableNumber,
      cfoQuality: z.string(),
      valuationRange: z.string(),
      targetPriceRange: TargetPriceRangeSchema.nullable(),
      signals: z.array(z.string()),
      recommendation: z.string(),
    }).strict(),
    credit: z.object({
      interestCoverageNormalized: NullableNumber,
      netDebtEbitda: NullableNumber,
      cashFlowCoverage: z.string(),
      riskLevel: z.enum(['low', 'medium', 'high', 'very-high', 'unknown']),
      recommendation: z.string(),
    }).strict(),
  }).strict(),
  sourceFacts: z.array(FinancialFactSchema),
  calculationAudit: z.object({
    formulaVersion: z.string(),
    annualizationFactor: z.number().positive(),
    periodDays: z.number().positive(),
    metrics: z.array(MetricAuditSchema),
    warnings: z.array(z.string()),
  }).strict(),
  executiveSummary: z.string(),
  detailedAnalysis: z.string(),
}).strict();
