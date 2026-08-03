import { z } from 'zod';
import {
  AuditOpinionSchema,
  CompanyInfoSchema,
  DuPontAnalysisSchema,
  FactPeriodSchema,
  FinancialAnalysisSchema,
  FinancialFactKeySchema,
  FinancialFactSchema,
  FinancialRatiosSchema,
  IndustryTypeSchema,
  MetricAuditSchema,
  RedFlagSchema,
  ReportExtractionSchema,
  RiskScoresSchema,
  SourceReferenceSchema,
  TargetPriceRangeSchema,
} from './schema';

export type SourceReference = z.infer<typeof SourceReferenceSchema>;
export type FinancialFactKey = z.infer<typeof FinancialFactKeySchema>;
export type FactPeriod = z.infer<typeof FactPeriodSchema>;
export type FinancialFact = z.infer<typeof FinancialFactSchema>;
export type IndustryType = z.infer<typeof IndustryTypeSchema>;
export type ReportExtraction = z.infer<typeof ReportExtractionSchema>;
export type MetricAudit = z.infer<typeof MetricAuditSchema>;
export type CompanyInfo = z.infer<typeof CompanyInfoSchema>;
export type AuditOpinion = z.infer<typeof AuditOpinionSchema>;
export type FinancialRatios = z.infer<typeof FinancialRatiosSchema>;
export type DuPontAnalysis = z.infer<typeof DuPontAnalysisSchema>;
export type RedFlag = z.infer<typeof RedFlagSchema>;
export type RiskScores = z.infer<typeof RiskScoresSchema>;
export type TargetPriceRange = z.infer<typeof TargetPriceRangeSchema>;
export type FinancialAnalysis = z.infer<typeof FinancialAnalysisSchema>;

export type RedFlagSeverity = RedFlag['severity'];

export interface AnalyzeResponse {
  success: boolean;
  data?: FinancialAnalysis;
  error?: string;
  requestId?: string;
}
