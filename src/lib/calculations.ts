import { FinancialAnalysisSchema } from './schema';
import type {
  FactPeriod,
  FinancialAnalysis,
  FinancialFact,
  FinancialFactKey,
  IndustryType,
  MetricAudit,
  RedFlag,
  ReportExtraction,
  SourceReference,
  TargetPriceRange,
} from './types';

const FORMULA_VERSION = '2026-08-v1';
const EPSILON = 1e-12;

type FactLookup = Map<string, FinancialFact>;

interface ValuationMultiples {
  evEbitda: [number, number, number] | null;
  pe: [number, number, number] | null;
  pb: [number, number, number] | null;
}

const VALUATION_MULTIPLES: Record<IndustryType, ValuationMultiples> = {
  manufacturing: { evEbitda: [6, 8, 10], pe: [12, 16, 20], pb: [1, 1.5, 2] },
  technology: { evEbitda: [8, 12, 16], pe: [18, 25, 32], pb: [2, 3, 4] },
  consumer: { evEbitda: [7, 10, 13], pe: [15, 20, 25], pb: [1.5, 2.5, 3.5] },
  healthcare: { evEbitda: [8, 12, 16], pe: [18, 25, 32], pb: [2, 3, 4] },
  utilities: { evEbitda: [6, 8, 10], pe: [12, 15, 18], pb: [1, 1.4, 1.8] },
  'real-estate': { evEbitda: [8, 10, 12], pe: [12, 16, 20], pb: [0.8, 1.1, 1.5] },
  financial: { evEbitda: null, pe: [8, 12, 16], pb: [0.8, 1.2, 1.8] },
  services: { evEbitda: [7, 10, 13], pe: [15, 20, 25], pb: [1.5, 2.3, 3] },
  other: { evEbitda: [6, 9, 12], pe: [12, 18, 24], pb: [1, 1.8, 2.5] },
  unknown: { evEbitda: [6, 9, 12], pe: [12, 18, 24], pb: [1, 1.8, 2.5] },
};

function factId(key: FinancialFactKey, period: FactPeriod): string {
  return `${period}.${key}`;
}

function toLookup(facts: FinancialFact[], warnings: string[]): FactLookup {
  const lookup = new Map<string, FinancialFact>();
  for (const fact of facts) {
    const id = factId(fact.key, fact.period);
    if (lookup.has(id)) {
      warnings.push(`來源資料重複：${id}；計算採用第一筆。`);
      continue;
    }
    lookup.set(id, fact);
  }
  return lookup;
}

function value(lookup: FactLookup, key: FinancialFactKey, period: FactPeriod = 'current'): number | null {
  return lookup.get(factId(key, period))?.value ?? null;
}

function source(lookup: FactLookup, key: FinancialFactKey, period: FactPeriod = 'current'): SourceReference | null {
  return lookup.get(factId(key, period))?.source ?? null;
}

function firstSource(lookup: FactLookup, refs: Array<[FinancialFactKey, FactPeriod?]>): SourceReference | null {
  for (const [key, period = 'current'] of refs) {
    const found = source(lookup, key, period);
    if (found) return found;
  }
  return null;
}

function finiteOrNull(input: number | null): number | null {
  return input !== null && Number.isFinite(input) ? input : null;
}

function clean(input: number | null, decimals = 8): number | null {
  if (input === null || !Number.isFinite(input)) return null;
  const rounded = Number(input.toFixed(decimals));
  return Object.is(rounded, -0) ? 0 : rounded;
}

function divide(numerator: number | null, denominator: number | null): number | null {
  if (numerator === null || denominator === null || Math.abs(denominator) < EPSILON) return null;
  return finiteOrNull(numerator / denominator);
}

function average(current: number | null, opening: number | null): number | null {
  if (current === null || opening === null) return null;
  return (current + opening) / 2;
}

function sumRequired(...numbers: Array<number | null>): number | null {
  return numbers.every((item) => item !== null)
    ? numbers.reduce<number>((total, item) => total + (item as number), 0)
    : null;
}

function addMetric(
  metrics: MetricAudit[],
  metric: string,
  formula: string,
  inputs: string[],
  result: number | null,
  sourceFactKeys: string[],
): number | null {
  const checked = clean(result);
  metrics.push({ metric, formula, inputs, value: checked, sourceFactKeys });
  return checked;
}

function getAnnualization(extraction: ReportExtraction, warnings: string[]) {
  const { reportType, quartersReported, periodStart, periodEnd } = extraction.companyInfo;
  let factor = 1;

  if (reportType === '季報') {
    if (quartersReported >= 1 && quartersReported <= 4) {
      factor = 4 / quartersReported;
    } else {
      warnings.push('季報缺少有效 quartersReported，年度化係數保守採 1；年度化指標可信度降低。');
    }
  }

  let days = reportType === '年報' ? 365 : quartersReported > 0 ? 365 * quartersReported / 4 : 365;
  if (periodStart && periodEnd) {
    const start = Date.parse(periodStart);
    const end = Date.parse(periodEnd);
    if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
      const exactDays = Math.round((end - start) / 86_400_000) + 1;
      if (exactDays >= 60 && exactDays <= 370) days = exactDays;
    }
  }

  return { factor, days };
}

function annualizationNote(extraction: ReportExtraction): string {
  const { reportType, quartersReported } = extraction.companyInfo;
  if (reportType === '年報' || quartersReported === 4) return '年度累計數，無需年化。';
  if (quartersReported === 3) return '前三季累計數 × 4/3，以直線外推方式估算 Q4；未反映季節性。';
  if (quartersReported === 2) return '前二季累計數 × 2，以直線外推方式估算 Q3–Q4；未反映季節性。';
  if (quartersReported === 1) return 'Q1 累計數 × 4，以直線外推方式估算 Q2–Q4；季節性風險較高。';
  return '報告涵蓋季數不明，未進行年化。';
}

function amountUnitLabel(unit: ReportExtraction['companyInfo']['amountUnit']): string {
  switch (unit) {
    case 'units': return '元';
    case 'thousands': return '千元';
    case 'millions': return '百萬元';
    case 'billions': return '十億元';
    default: return '（單位未確認）';
  }
}

function buildBeneish(lookup: FactLookup, metrics: MetricAudit[]) {
  const c = (key: FinancialFactKey) => value(lookup, key, 'current');
  const p = (key: FinancialFactKey) => value(lookup, key, 'priorComparable');

  const dsri = divide(divide(c('accountsReceivable'), c('revenue')), divide(p('accountsReceivable'), p('revenue')));
  const grossMarginCurrent = divide(sumRequired(c('revenue'), c('costOfGoodsSold') === null ? null : -c('costOfGoodsSold')!), c('revenue'));
  const grossMarginPrior = divide(sumRequired(p('revenue'), p('costOfGoodsSold') === null ? null : -p('costOfGoodsSold')!), p('revenue'));
  const gmi = divide(grossMarginPrior, grossMarginCurrent);
  const assetQualityCurrent = c('totalAssets') === null
    ? null
    : 1 - (sumRequired(c('currentAssets'), c('ppeNet')) ?? Number.NaN) / c('totalAssets')!;
  const assetQualityPrior = p('totalAssets') === null
    ? null
    : 1 - (sumRequired(p('currentAssets'), p('ppeNet')) ?? Number.NaN) / p('totalAssets')!;
  const aqi = divide(finiteOrNull(assetQualityCurrent), finiteOrNull(assetQualityPrior));
  const sgi = divide(c('revenue'), p('revenue'));
  const depi = divide(
    divide(p('depreciationExpense'), sumRequired(p('depreciationExpense'), p('ppeNet'))),
    divide(c('depreciationExpense'), sumRequired(c('depreciationExpense'), c('ppeNet'))),
  );
  const sgai = divide(divide(c('sgaExpense'), c('revenue')), divide(p('sgaExpense'), p('revenue')));
  const debtCurrent = sumRequired(c('currentLiabilities'), c('longTermDebt'));
  const debtPrior = sumRequired(p('currentLiabilities'), p('longTermDebt'));
  const lvgi = divide(divide(debtCurrent, c('totalAssets')), divide(debtPrior, p('totalAssets')));
  const tata = divide(sumRequired(c('netIncome'), c('cfo') === null ? null : -c('cfo')!), c('totalAssets'));

  const components = [dsri, gmi, aqi, sgi, depi, sgai, tata, lvgi];
  const score = components.every((item) => item !== null && Number.isFinite(item))
    ? -4.84 + 0.92 * dsri! + 0.528 * gmi! + 0.404 * aqi! + 0.892 * sgi!
      + 0.115 * depi! - 0.172 * sgai! + 4.679 * tata! - 0.327 * lvgi!
    : null;

  addMetric(
    metrics,
    'beneishMScore',
    '-4.84 + 0.92×DSRI + 0.528×GMI + 0.404×AQI + 0.892×SGI + 0.115×DEPI − 0.172×SGAI + 4.679×TATA − 0.327×LVGI',
    components.map((item, index) => `${['DSRI', 'GMI', 'AQI', 'SGI', 'DEPI', 'SGAI', 'TATA', 'LVGI'][index]}=${clean(item) ?? 'N/A'}`),
    score,
    [
      'current.accountsReceivable', 'priorComparable.accountsReceivable',
      'current.revenue', 'priorComparable.revenue', 'current.costOfGoodsSold',
      'priorComparable.costOfGoodsSold', 'current.totalAssets', 'priorComparable.totalAssets',
      'current.cfo', 'current.netIncome',
    ],
  );

  return clean(score);
}

function buildAltman(
  lookup: FactLookup,
  extraction: ReportExtraction,
  annualizationFactor: number,
  metrics: MetricAudit[],
) {
  if (extraction.companyInfo.isFinancialInstitution) {
    addMetric(metrics, 'altmanZScore', '金融業不適用 Altman Z-Score', [], null, []);
    return { score: null, model: '金融業不適用 Altman Z-Score。' };
  }

  const assets = value(lookup, 'totalAssets');
  const liabilities = value(lookup, 'totalLiabilities');
  const workingCapital = sumRequired(value(lookup, 'currentAssets'), value(lookup, 'currentLiabilities') === null ? null : -value(lookup, 'currentLiabilities')!);
  const retainedEarnings = value(lookup, 'retainedEarnings');
  const annualizedEbit = value(lookup, 'ebit') === null ? null : value(lookup, 'ebit')! * annualizationFactor;
  const sales = value(lookup, 'revenue') === null ? null : value(lookup, 'revenue')! * annualizationFactor;
  const marketValueEquity = value(lookup, 'marketValueEquity');
  const bookEquity = value(lookup, 'totalEquity');

  let score: number | null = null;
  let model: string;
  if (extraction.companyInfo.industryType === 'manufacturing' && marketValueEquity !== null) {
    const parts = [
      divide(workingCapital, assets),
      divide(retainedEarnings, assets),
      divide(annualizedEbit, assets),
      divide(marketValueEquity, liabilities),
      divide(sales, assets),
    ];
    if (parts.every((item) => item !== null)) {
      score = 1.2 * parts[0]! + 1.4 * parts[1]! + 3.3 * parts[2]! + 0.6 * parts[3]! + parts[4]!;
    }
    model = '公開製造業原始 Z 模型；安全 >2.99、灰色 1.81–2.99、危險 <1.81。';
  } else {
    const parts = [
      divide(workingCapital, assets),
      divide(retainedEarnings, assets),
      divide(annualizedEbit, assets),
      divide(bookEquity, liabilities),
    ];
    if (parts.every((item) => item !== null)) {
      score = 6.56 * parts[0]! + 3.26 * parts[1]! + 6.72 * parts[2]! + 1.05 * parts[3]!;
    }
    model = '非上市市值資料不足時採 Z″ 非製造業／私有公司模型；安全 >2.6、灰色 1.1–2.6、危險 <1.1。';
  }

  addMetric(
    metrics,
    'altmanZScore',
    model,
    [`年度化係數=${annualizationFactor}`],
    score,
    ['current.currentAssets', 'current.currentLiabilities', 'current.retainedEarnings', 'current.ebit', 'current.totalAssets', 'current.totalLiabilities', 'current.totalEquity'],
  );
  return { score: clean(score), model };
}

function buildPiotroski(lookup: FactLookup, metrics: MetricAudit[]) {
  const c = (key: FinancialFactKey) => value(lookup, key, 'current');
  const p = (key: FinancialFactKey) => value(lookup, key, 'priorComparable');

  const roaCurrent = divide(c('netIncome'), c('totalAssets'));
  const roaPrior = divide(p('netIncome'), p('totalAssets'));
  const cfoRoa = divide(c('cfo'), c('totalAssets'));
  const leverageCurrent = divide(c('longTermDebt'), c('totalAssets'));
  const leveragePrior = divide(p('longTermDebt'), p('totalAssets'));
  const currentRatioCurrent = divide(c('currentAssets'), c('currentLiabilities'));
  const currentRatioPrior = divide(p('currentAssets'), p('currentLiabilities'));
  const grossMarginCurrent = divide(c('grossProfit'), c('revenue'));
  const grossMarginPrior = divide(p('grossProfit'), p('revenue'));
  const turnoverCurrent = divide(c('revenue'), c('totalAssets'));
  const turnoverPrior = divide(p('revenue'), p('totalAssets'));

  const rawSignals: Array<boolean | null> = [
    roaCurrent === null ? null : roaCurrent > 0,
    cfoRoa === null ? null : cfoRoa > 0,
    roaCurrent === null || roaPrior === null ? null : roaCurrent > roaPrior,
    cfoRoa === null || roaCurrent === null ? null : cfoRoa > roaCurrent,
    leverageCurrent === null || leveragePrior === null ? null : leverageCurrent < leveragePrior,
    currentRatioCurrent === null || currentRatioPrior === null ? null : currentRatioCurrent > currentRatioPrior,
    c('sharesOutstanding') === null || p('sharesOutstanding') === null ? null : c('sharesOutstanding')! <= p('sharesOutstanding')!,
    grossMarginCurrent === null || grossMarginPrior === null ? null : grossMarginCurrent > grossMarginPrior,
    turnoverCurrent === null || turnoverPrior === null ? null : turnoverCurrent > turnoverPrior,
  ];

  const score = rawSignals.every((signal) => signal !== null)
    ? rawSignals.filter(Boolean).length
    : null;

  addMetric(
    metrics,
    'piotroskiFScore',
    '九項二元訊號完整具備時才計分：ROA、CFO、ΔROA、應計品質、Δ槓桿、Δ流動性、未增發、Δ毛利率、Δ資產週轉率。',
    rawSignals.map((signal, index) => `F${index + 1}=${signal === null ? 'N/A' : signal ? 1 : 0}`),
    score,
    ['current.netIncome', 'current.cfo', 'current.totalAssets', 'priorComparable.netIncome', 'priorComparable.totalAssets', 'current.longTermDebt', 'priorComparable.longTermDebt', 'current.sharesOutstanding', 'priorComparable.sharesOutstanding'],
  );

  return clean(score, 0);
}

function riskInterpretations(
  beneish: number | null,
  altman: number | null,
  altmanModel: string,
  piotroski: number | null,
) {
  const beneishInterpretation = beneish === null
    ? '資料不足，無法依八變數 Beneish 模型計算。'
    : beneish > -1.78 ? '高於 -1.78，模型顯示盈餘操縱風險較高；需進一步查核。' : '不高於 -1.78，模型未顯示明顯盈餘操縱訊號。';

  let altmanInterpretation = '資料不足，無法計算。';
  if (altman !== null) {
    const original = altmanModel.startsWith('公開製造業');
    const safe = original ? 2.99 : 2.6;
    const distress = original ? 1.81 : 1.1;
    altmanInterpretation = altman > safe ? '安全區' : altman < distress ? '危險區' : '灰色區';
  }

  const piotroskiInterpretation = piotroski === null
    ? '九項必要資料未完整揭露，避免以部分資料硬算總分。'
    : piotroski >= 7 ? '基本面強（7–9）。' : piotroski >= 4 ? '基本面中等（4–6）。' : '基本面偏弱（0–3）。';

  return { beneishInterpretation, altmanInterpretation, piotroskiInterpretation };
}

function scenarioAverage(methods: TargetPriceRange['methods'], index: 'low' | 'base' | 'high'): number | null {
  const available = methods.map((method) => method[index]).filter((item): item is number => item !== null && Number.isFinite(item));
  return available.length ? clean(available.reduce((sum, item) => sum + item, 0) / available.length, 4) : null;
}

function buildTargetPrice(
  extraction: ReportExtraction,
  lookup: FactLookup,
  normalizedEbitda: number | null,
  netDebt: number | null,
  annualizationFactor: number,
  metrics: MetricAudit[],
  warnings: string[],
): TargetPriceRange {
  const { amountScale, amountUnit, quartersReported, reportType, industryType, isFinancialInstitution } = extraction.companyInfo;
  const amountUnitKnown = amountUnit !== 'unknown';
  const shares = value(lookup, 'sharesOutstanding');
  const reportedEps = value(lookup, 'eps');
  const netIncome = value(lookup, 'netIncomeAttributable') ?? value(lookup, 'netIncome');
  const equity = value(lookup, 'equityAttributable') ?? value(lookup, 'totalEquity');
  const normalizedAnnualEbitda = normalizedEbitda === null ? null : normalizedEbitda * annualizationFactor;
  const weightedAverageShares = value(lookup, 'weightedAverageShares') ?? shares;
  const derivedEps = amountUnitKnown && netIncome !== null && weightedAverageShares !== null && weightedAverageShares > 0
    ? netIncome * amountScale / weightedAverageShares
    : null;
  const epsBasis = reportedEps ?? derivedEps;
  const annualizedEps = epsBasis === null ? null : epsBasis * annualizationFactor;
  const bvps = amountUnitKnown && equity !== null && shares !== null && shares > 0 ? equity * amountScale / shares : null;
  const multiples = VALUATION_MULTIPLES[industryType];
  const methodResults: TargetPriceRange['methods'] = [];
  const valuationWarnings = [
    '估值倍數是內建情境假設，並非即時市場或同業交易資料。',
    '目標價未納入目前股價、流動性折價、控制權溢價與未揭露事件。',
  ];

  if (reportedEps !== null && derivedEps !== null && Math.abs(derivedEps) > EPSILON) {
    const difference = Math.abs(reportedEps - derivedEps) / Math.abs(derivedEps);
    if (difference > 0.1) {
      valuationWarnings.push(`揭露 EPS 與「淨利÷流通股數」差異 ${(difference * 100).toFixed(1)}%，可能源於加權平均股數、歸屬口徑或稀釋效果；P/E 採財報揭露 EPS。`);
    }
  }

  if (multiples.pe && annualizedEps !== null && annualizedEps > 0) {
    methodResults.push({
      method: 'P/E',
      low: clean(annualizedEps * multiples.pe[0], 4),
      base: clean(annualizedEps * multiples.pe[1], 4),
      high: clean(annualizedEps * multiples.pe[2], 4),
      assumptions: `全年預估 EPS × ${multiples.pe.join('x / ')}x。`,
    });
  }

  if (amountUnitKnown && !isFinancialInstitution && multiples.evEbitda && normalizedAnnualEbitda !== null && normalizedAnnualEbitda > 0 && shares !== null && shares > 0 && netDebt !== null) {
    const rawPrices = multiples.evEbitda.map((multiple) => ((normalizedAnnualEbitda * multiple - netDebt) * amountScale) / shares) as [number, number, number];
    if (rawPrices.some((price) => price <= 0)) {
      valuationWarnings.push('部分 EV/EBITDA 情境的企業價值不足以覆蓋淨負債，對應股權價值以 0 為下限。');
    }
    const prices = rawPrices.map((price) => Math.max(0, price)) as [number, number, number];
    methodResults.push({
      method: 'EV/EBITDA',
      low: clean(prices[0], 4),
      base: clean(prices[1], 4),
      high: clean(prices[2], 4),
      assumptions: `全年常態化 EBITDA × ${multiples.evEbitda.join('x / ')}x，減淨負債後除以實際流通股數。`,
    });
  }

  if (multiples.pb && bvps !== null && bvps > 0) {
    methodResults.push({
      method: 'P/B',
      low: clean(bvps * multiples.pb[0], 4),
      base: clean(bvps * multiples.pb[1], 4),
      high: clean(bvps * multiples.pb[2], 4),
      assumptions: `每股淨值 × ${multiples.pb.join('x / ')}x。`,
    });
  }

  if (shares === null || shares <= 0) valuationWarnings.push('缺少換算為「實際股數」的流通股數，無法使用 EV/EBITDA 或計算 BVPS。');
  if (!amountUnitKnown) valuationWarnings.push('財報金額單位無法確認，停用需要 amountScale 的 EV/EBITDA、衍生 EPS 與 P/B 計算。');
  if (industryType === 'unknown') valuationWarnings.push('產業分類不明，倍數採通用情境，估值可信度較低。');
  if (reportType === '季報' && quartersReported < 4) valuationWarnings.push('季度數字採直線年化，未建模季節性與管理層財測。');

  let confidence: TargetPriceRange['confidence'] = 'unavailable';
  if (methodResults.length >= 2) confidence = quartersReported === 1 || industryType === 'unknown' ? 'low' : 'medium';
  else if (methodResults.length === 1) confidence = 'low';

  const low = scenarioAverage(methodResults, 'low');
  const base = scenarioAverage(methodResults, 'base');
  const high = scenarioAverage(methodResults, 'high');
  const methodNames = methodResults.map((item) => item.method).join('、') || '無可用方法';
  const methodology = `${methodNames}；各方法的保守／基本／樂觀結果採算術平均。${annualizationNote(extraction)} ${valuationWarnings.join(' ')}`;

  addMetric(
    metrics,
    'targetPriceBase',
    '各可用估值方法基本情境目標價的算術平均',
    methodResults.map((item) => `${item.method}=${item.base ?? 'N/A'}`),
    base,
    ['current.eps', 'current.netIncomeAttributable', 'current.weightedAverageShares', 'current.ebitda', 'current.interestBearingDebt', 'current.cash', 'current.equityAttributable', 'current.sharesOutstanding'],
  );
  warnings.push(...valuationWarnings);

  return {
    low,
    base,
    high,
    eps: clean(reportedEps ?? derivedEps, 6),
    annualizedEps: clean(annualizedEps, 6),
    annualizedEbitda: clean(normalizedAnnualEbitda),
    bvps: clean(bvps, 6),
    sharesOutstanding: clean(shares, 0),
    quartersReported: quartersReported || null,
    isQuarterlyAnnualized: reportType === '季報' && quartersReported > 0 && quartersReported < 4,
    annualizationNote: annualizationNote(extraction),
    methodology,
    confidence,
    warnings: valuationWarnings,
    methods: methodResults,
  };
}

function buildDerivedRedFlags(
  extraction: ReportExtraction,
  lookup: FactLookup,
  ratios: FinancialAnalysis['ratios'],
  fcf: number | null,
): RedFlag[] {
  const flags: RedFlag[] = extraction.redFlags.map((flag) => ({
    severity: flag.severity,
    category: flag.category,
    description: flag.description,
    evidence: `PDF 第 ${flag.source.page} 頁「${flag.source.section}」：${flag.source.excerpt}`,
    source: flag.source,
  }));

  const push = (
    severity: RedFlag['severity'],
    category: string,
    description: string,
    evidence: string,
    refs: Array<[FinancialFactKey, FactPeriod?]>,
  ) => {
    const foundSource = firstSource(lookup, refs);
    if (!foundSource) return;
    flags.push({ severity, category, description, evidence, source: foundSource });
  };

  if (extraction.auditOpinion.type !== '無保留意見' && extraction.auditOpinion.type !== '不確定') {
    const auditSource = extraction.auditOpinion.sources[0];
    if (auditSource) flags.push({
      severity: 'high',
      category: '審計意見',
      description: `會計師出具「${extraction.auditOpinion.type}」。`,
      evidence: `PDF 第 ${auditSource.page} 頁：${auditSource.excerpt}`,
      source: auditSource,
    });
  }
  if (extraction.auditOpinion.goingConcern) {
    const auditSource = extraction.auditOpinion.sources[0];
    if (auditSource) flags.push({
      severity: 'high',
      category: '繼續經營',
      description: extraction.auditOpinion.goingConcernDetails || '存在繼續經營重大不確定性。',
      evidence: `PDF 第 ${auditSource.page} 頁：${auditSource.excerpt}`,
      source: auditSource,
    });
  }
  if (ratios.cashFlow.cfoToNetIncome !== null && ratios.cashFlow.cfoToNetIncome < 0.8) {
    push('high', '現金流品質', '營業現金流未能充分支撐帳面淨利。', `CFO／淨利 = ${ratios.cashFlow.cfoToNetIncome.toFixed(2)}x（程式計算）。`, [['cfo'], ['netIncome']]);
  }
  if (fcf !== null && fcf < 0) {
    push('medium', '自由現金流', '營業現金流扣除資本支出後為負。', `FCF = ${fcf.toLocaleString('zh-TW')}（財報原始金額單位）。`, [['cfo'], ['capex']]);
  }
  if (ratios.liquidity.current !== null && ratios.liquidity.current < 1) {
    push('high', '流動性', '流動資產低於流動負債，短期償債緩衝偏弱。', `流動比率 = ${ratios.liquidity.current.toFixed(2)}x（程式計算）。`, [['currentAssets'], ['currentLiabilities']]);
  }
  if (ratios.leverage.interestCoverage !== null && ratios.leverage.interestCoverage < 1.5) {
    push('high', '償債能力', '本業獲利對利息費用的覆蓋偏低。', `利息保障倍數 = ${ratios.leverage.interestCoverage.toFixed(2)}x（程式計算）。`, [['ebit'], ['interestExpense']]);
  }

  const severityRank = { high: 0, medium: 1, low: 2 } as const;
  const seen = new Set<string>();
  return flags
    .sort((a, b) => severityRank[a.severity] - severityRank[b.severity])
    .filter((flag) => {
      const id = `${flag.category}:${flag.description}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .slice(0, 12);
}

function buildRecommendations(
  extraction: ReportExtraction,
  ratios: FinancialAnalysis['ratios'],
  redFlags: RedFlag[],
  targetPrice: TargetPriceRange,
  normalizedInterestCoverage: number | null,
  netDebtEbitda: number | null,
) {
  const signals = [...extraction.qualitativeSignals];
  let investmentScore = 0;
  if (ratios.profitability.roe !== null && ratios.profitability.roe >= 0.15) {
    investmentScore += 1;
    signals.unshift(`✅ 程式計算 ROE ${(ratios.profitability.roe * 100).toFixed(1)}%，資本報酬具支撐。`);
  }
  if (ratios.cashFlow.fcf !== null && ratios.cashFlow.fcf > 0) {
    investmentScore += 1;
    signals.unshift('✅ 程式計算自由現金流為正。');
  }
  if (ratios.cashFlow.cfoToNetIncome !== null && ratios.cashFlow.cfoToNetIncome < 0.8) investmentScore -= 1;
  if (ratios.leverage.debtRatio !== null && ratios.leverage.debtRatio > 0.7) investmentScore -= 1;
  investmentScore -= redFlags.filter((flag) => flag.severity === 'high').length;

  const valuationCaution = targetPrice.confidence === 'unavailable'
    ? '因估值必要資料不足，本報告不提供每股目標區間。'
    : `估值可信度為${targetPrice.confidence === 'medium' ? '中' : '低'}，倍數屬內建情境而非即時同業報價。`;
  const investmentRecommendation = investmentScore >= 2
    ? `財務面偏正向，可進入下一階段研究，但仍須核對來源頁面及最新營運資訊。${valuationCaution}`
    : investmentScore <= -2
      ? `財務紅旗或資金結構風險偏高，投資決策宜保守，應先釐清高風險事項。${valuationCaution}`
      : `財務訊號中性，正負因素並存；不宜僅依本份財報決定買賣。${valuationCaution}`;

  let riskLevel: FinancialAnalysis['scenarios']['credit']['riskLevel'] = 'unknown';
  if (normalizedInterestCoverage !== null || netDebtEbitda !== null || ratios.liquidity.current !== null) {
    if (
      extraction.auditOpinion.goingConcern
      || (normalizedInterestCoverage !== null && normalizedInterestCoverage < 1)
      || (netDebtEbitda !== null && netDebtEbitda > 6)
      || (ratios.liquidity.current !== null && ratios.liquidity.current < 0.8)
    ) riskLevel = 'very-high';
    else if (
      (normalizedInterestCoverage !== null && normalizedInterestCoverage < 1.5)
      || (netDebtEbitda !== null && netDebtEbitda > 4)
      || (ratios.leverage.debtRatio !== null && ratios.leverage.debtRatio > 0.75)
    ) riskLevel = 'high';
    else if (
      (normalizedInterestCoverage !== null && normalizedInterestCoverage < 3)
      || (netDebtEbitda !== null && netDebtEbitda > 2.5)
      || (ratios.leverage.debtRatio !== null && ratios.leverage.debtRatio > 0.6)
    ) riskLevel = 'medium';
    else riskLevel = 'low';
  }

  let cashFlowCoverage = ratios.cashFlow.cfoToNetIncome === null
    ? '必要資料不足，無法計算 CFO／淨利；授信審查需補現金流量表與損益表數據。'
    : `CFO／淨利為 ${ratios.cashFlow.cfoToNetIncome.toFixed(2)}x；${ratios.cashFlow.cfoToNetIncome >= 1 ? '現金流對帳面獲利的支撐良好。' : ratios.cashFlow.cfoToNetIncome >= 0.8 ? '支撐尚可但仍需觀察。' : '現金支撐偏弱。'}`;
  let creditRecommendation = riskLevel === 'unknown'
    ? '資料不足，暫不應形成授信結論；需補齊利息、負債與現金流資料。'
    : riskLevel === 'low' ? '量化償債指標未見明顯壓力，可依一般授信程序續審，並核對擔保與契約條款。'
      : riskLevel === 'medium' ? '建議設定財務約束條款並持續監控現金流、槓桿與到期債務。'
        : '建議提高授信審查層級，確認還款來源、擔保覆蓋及短期流動性後再決策。';

  if (extraction.companyInfo.isFinancialInstitution) {
    riskLevel = 'unknown';
    cashFlowCoverage = '一般企業 CFO／淨利與 EBITDA 授信框架不適用金融機構。';
    creditRecommendation = '金融機構應改用資本適足率、流動性覆蓋率、逾放與備抵等監理指標，本模型不形成授信風險等級。';
  }

  return { signals, investmentRecommendation, riskLevel, cashFlowCoverage, creditRecommendation };
}

export function buildFinancialAnalysis(extraction: ReportExtraction): FinancialAnalysis {
  const warnings = [...extraction.extractionWarnings];
  const metrics: MetricAudit[] = [];
  const lookup = toLookup(extraction.facts, warnings);
  const { factor: annualizationFactor, days: periodDays } = getAnnualization(extraction, warnings);

  const current = (key: FinancialFactKey) => value(lookup, key);
  const opening = (key: FinancialFactKey) => value(lookup, key, 'opening');
  const prior = (key: FinancialFactKey) => value(lookup, key, 'priorComparable');

  const checkIdentity = (label: string, reported: number | null, calculated: number | null) => {
    if (reported === null || calculated === null) return;
    const scale = Math.max(Math.abs(reported), Math.abs(calculated), 1);
    const difference = Math.abs(reported - calculated) / scale;
    if (difference > 0.02) {
      warnings.push(`${label}交叉核對差異 ${(difference * 100).toFixed(1)}%；保留財報直接揭露值，請依來源頁面確認口徑。`);
    }
  };

  checkIdentity(
    '毛利與「營收−營業成本」',
    current('grossProfit'),
    sumRequired(current('revenue'), current('costOfGoodsSold') === null ? null : -current('costOfGoodsSold')!),
  );
  checkIdentity(
    '負債與「資產−權益」',
    current('totalLiabilities'),
    sumRequired(current('totalAssets'), current('totalEquity') === null ? null : -current('totalEquity')!),
  );
  checkIdentity(
    'EBITDA 與「EBIT＋折舊攤銷」',
    current('ebitda'),
    sumRequired(current('ebit'), current('depreciationAmortization')),
  );

  let ebitda = current('ebitda');
  if (ebitda === null) {
    ebitda = sumRequired(current('ebit'), current('depreciationAmortization'));
    if (ebitda !== null) warnings.push('EBITDA 未直接揭露，採 EBIT＋折舊攤銷計算。');
  }

  const taxRateRaw = divide(current('taxExpense'), current('pretaxIncome'));
  const taxRate = taxRateRaw !== null && taxRateRaw >= 0 && taxRateRaw <= 0.5 ? taxRateRaw : 0.2;
  if (taxRate !== taxRateRaw) warnings.push('有效稅率資料不足或異常，ROIC 採 20% 標準化稅率假設。');

  const normalizedEbit = current('ebit') === null
    ? null
    : current('ebit')! + extraction.normalizationAdjustments.filter((item) => item.metric !== 'ebitda-only').reduce((sum, item) => sum + item.amount, 0);
  const normalizedEbitda = ebitda === null
    ? null
    : ebitda + extraction.normalizationAdjustments.filter((item) => item.metric !== 'ebit-only').reduce((sum, item) => sum + item.amount, 0);
  const netDebt = sumRequired(current('interestBearingDebt'), current('cash') === null ? null : -current('cash')!, current('shortTermInvestments') === null ? 0 : -current('shortTermInvestments')!);
  const fcf = sumRequired(current('cfo'), current('capex') === null ? null : -current('capex')!);

  const grossMargin = addMetric(metrics, 'grossMargin', '毛利 ÷ 營收', [`grossProfit=${current('grossProfit') ?? 'N/A'}`, `revenue=${current('revenue') ?? 'N/A'}`], divide(current('grossProfit'), current('revenue')), ['current.grossProfit', 'current.revenue']);
  const ebitMargin = addMetric(metrics, 'ebitMargin', 'EBIT ÷ 營收', [], divide(current('ebit'), current('revenue')), ['current.ebit', 'current.revenue']);
  const ebitdaMargin = addMetric(metrics, 'ebitdaMargin', 'EBITDA ÷ 營收', [], divide(ebitda, current('revenue')), ['current.ebitda', 'current.ebit', 'current.depreciationAmortization', 'current.revenue']);
  const netMargin = addMetric(metrics, 'netMargin', '稅後淨利 ÷ 營收', [], divide(current('netIncome'), current('revenue')), ['current.netIncome', 'current.revenue']);
  const avgAssets = average(current('totalAssets'), opening('totalAssets'));
  const avgEquity = average(current('totalEquity'), opening('totalEquity'));
  const roa = addMetric(metrics, 'roa', '年度化稅後淨利 ÷ 平均總資產', [`annualizationFactor=${annualizationFactor}`], divide(current('netIncome') === null ? null : current('netIncome')! * annualizationFactor, avgAssets), ['current.netIncome', 'current.totalAssets', 'opening.totalAssets']);
  const roe = addMetric(metrics, 'roe', '年度化稅後淨利 ÷ 平均權益', [`annualizationFactor=${annualizationFactor}`], divide(current('netIncome') === null ? null : current('netIncome')! * annualizationFactor, avgEquity), ['current.netIncome', 'current.totalEquity', 'opening.totalEquity']);
  const investedCurrent = sumRequired(current('totalEquity'), current('interestBearingDebt'), current('cash') === null ? null : -current('cash')!);
  const investedOpening = sumRequired(opening('totalEquity'), opening('interestBearingDebt'), opening('cash') === null ? null : -opening('cash')!);
  const roic = addMetric(metrics, 'roic', '年度化 EBIT×(1−有效稅率) ÷ 平均投入資本', [`taxRate=${taxRate}`, `annualizationFactor=${annualizationFactor}`], divide(current('ebit') === null ? null : current('ebit')! * annualizationFactor * (1 - taxRate), average(investedCurrent, investedOpening)), ['current.ebit', 'current.taxExpense', 'current.pretaxIncome', 'current.totalEquity', 'current.interestBearingDebt', 'current.cash', 'opening.totalEquity', 'opening.interestBearingDebt', 'opening.cash']);
  const revenueGrowthRatio = divide(current('revenue'), prior('revenue'));
  const revenueGrowth = addMetric(metrics, 'revenueGrowth', '本期營收 ÷ 去年同期營收 − 1', [], revenueGrowthRatio === null ? null : revenueGrowthRatio - 1, ['current.revenue', 'priorComparable.revenue']);
  const currentRatio = addMetric(metrics, 'currentRatio', '流動資產 ÷ 流動負債', [], divide(current('currentAssets'), current('currentLiabilities')), ['current.currentAssets', 'current.currentLiabilities']);
  const quickRatio = addMetric(metrics, 'quickRatio', '(流動資產 − 存貨) ÷ 流動負債', [], divide(sumRequired(current('currentAssets'), current('inventory') === null ? null : -current('inventory')!), current('currentLiabilities')), ['current.currentAssets', 'current.inventory', 'current.currentLiabilities']);
  const debtRatio = addMetric(metrics, 'debtRatio', '總負債 ÷ 總資產', [], divide(current('totalLiabilities'), current('totalAssets')), ['current.totalLiabilities', 'current.totalAssets']);
  const netDebtEbitda = addMetric(metrics, 'netDebtEbitda', '淨負債 ÷ 年度化常態 EBITDA', [`annualizationFactor=${annualizationFactor}`], divide(netDebt, normalizedEbitda === null ? null : normalizedEbitda * annualizationFactor), ['current.interestBearingDebt', 'current.cash', 'current.shortTermInvestments', 'current.ebitda']);
  const interestCoverage = addMetric(metrics, 'interestCoverage', 'EBIT ÷ 利息費用', [], divide(current('ebit'), current('interestExpense')), ['current.ebit', 'current.interestExpense']);
  const dso = addMetric(metrics, 'dso', '平均應收帳款 ÷ 本期營收 × 報告天數', [`periodDays=${periodDays}`], divide(average(current('accountsReceivable'), opening('accountsReceivable')), current('revenue')) === null ? null : divide(average(current('accountsReceivable'), opening('accountsReceivable')), current('revenue'))! * periodDays, ['current.accountsReceivable', 'opening.accountsReceivable', 'current.revenue']);
  const dio = addMetric(metrics, 'dio', '平均存貨 ÷ 銷貨成本 × 報告天數', [`periodDays=${periodDays}`], divide(average(current('inventory'), opening('inventory')), current('costOfGoodsSold')) === null ? null : divide(average(current('inventory'), opening('inventory')), current('costOfGoodsSold'))! * periodDays, ['current.inventory', 'opening.inventory', 'current.costOfGoodsSold']);
  const dpo = addMetric(metrics, 'dpo', '平均應付帳款 ÷ 銷貨成本 × 報告天數', [`periodDays=${periodDays}`], divide(average(current('accountsPayable'), opening('accountsPayable')), current('costOfGoodsSold')) === null ? null : divide(average(current('accountsPayable'), opening('accountsPayable'))!, current('costOfGoodsSold'))! * periodDays, ['current.accountsPayable', 'opening.accountsPayable', 'current.costOfGoodsSold']);
  const ccc = addMetric(metrics, 'ccc', 'DSO＋DIO−DPO', [], dso === null || dio === null || dpo === null ? null : dso + dio - dpo, ['current.accountsReceivable', 'current.inventory', 'current.accountsPayable', 'current.revenue', 'current.costOfGoodsSold']);
  const cfoToNetIncome = addMetric(metrics, 'cfoToNetIncome', '營業現金流 ÷ 稅後淨利', [], divide(current('cfo'), current('netIncome')), ['current.cfo', 'current.netIncome']);
  addMetric(metrics, 'fcf', '營業現金流 − 資本支出', [], fcf, ['current.cfo', 'current.capex']);
  const assetTurnover = addMetric(metrics, 'assetTurnover', '年度化營收 ÷ 平均總資產', [`annualizationFactor=${annualizationFactor}`], divide(current('revenue') === null ? null : current('revenue')! * annualizationFactor, avgAssets), ['current.revenue', 'current.totalAssets', 'opening.totalAssets']);
  const equityMultiplier = addMetric(metrics, 'equityMultiplier', '平均總資產 ÷ 平均權益', [], divide(avgAssets, avgEquity), ['current.totalAssets', 'opening.totalAssets', 'current.totalEquity', 'opening.totalEquity']);
  const dupontRoe = addMetric(metrics, 'dupontRoe', '淨利率 × 年度化資產週轉率 × 權益乘數', [], netMargin === null || assetTurnover === null || equityMultiplier === null ? null : netMargin * assetTurnover * equityMultiplier, ['current.netIncome', 'current.revenue', 'current.totalAssets', 'opening.totalAssets', 'current.totalEquity', 'opening.totalEquity']);

  const ratios: FinancialAnalysis['ratios'] = {
    profitability: { grossMargin, ebitMargin, ebitdaMargin, netMargin, roa, roe, roic },
    growth: { revenueGrowth },
    liquidity: { current: currentRatio, quick: quickRatio },
    leverage: { debtRatio, netDebtEbitda, interestCoverage },
    efficiency: { dso, dio, dpo, ccc },
    cashFlow: { cfoToNetIncome, fcf: clean(fcf) },
  };

  const beneishMScore = buildBeneish(lookup, metrics);
  const altman = buildAltman(lookup, extraction, annualizationFactor, metrics);
  const piotroskiFScore = buildPiotroski(lookup, metrics);
  const interpretations = riskInterpretations(beneishMScore, altman.score, altman.model, piotroskiFScore);
  const redFlags = buildDerivedRedFlags(extraction, lookup, ratios, fcf);
  const targetPrice = buildTargetPrice(extraction, lookup, clean(normalizedEbitda), clean(netDebt), annualizationFactor, metrics, warnings);
  const normalizedInterestCoverage = divide(normalizedEbit, current('interestExpense'));
  const recommendations = buildRecommendations(extraction, ratios, redFlags, targetPrice, normalizedInterestCoverage, netDebtEbitda);

  const cfoQuality = cfoToNetIncome === null
    ? '資料不足：無法計算 CFO／淨利。'
    : cfoToNetIncome >= 1 ? `優：CFO／淨利 ${cfoToNetIncome.toFixed(2)}x。`
      : cfoToNetIncome >= 0.8 ? `良：CFO／淨利 ${cfoToNetIncome.toFixed(2)}x。`
        : cfoToNetIncome >= 0.5 ? `普通：CFO／淨利 ${cfoToNetIncome.toFixed(2)}x。`
          : `差：CFO／淨利 ${cfoToNetIncome.toFixed(2)}x。`;
  const valuationRange = targetPrice.base === null
    ? '必要資料不足，程式未產生每股目標價。'
    : `${extraction.companyInfo.currencyName}每股保守 ${targetPrice.low?.toLocaleString('zh-TW')}、基本 ${targetPrice.base.toLocaleString('zh-TW')}、樂觀 ${targetPrice.high?.toLocaleString('zh-TW')}；詳見方法與警告。`;
  const deterministicSummary = `程式依財報來源數字計算：ROE ${roe === null ? 'N/A' : `${(roe * 100).toFixed(1)}%`}、CFO／淨利 ${cfoToNetIncome === null ? 'N/A' : `${cfoToNetIncome.toFixed(2)}x`}、淨負債／EBITDA ${netDebtEbitda === null ? 'N/A' : `${netDebtEbitda.toFixed(2)}x`}，高風險紅旗 ${redFlags.filter((flag) => flag.severity === 'high').length} 項。`;

  const analysis: FinancialAnalysis = {
    schemaVersion: '2.0',
    companyInfo: {
      name: extraction.companyInfo.name,
      period: extraction.companyInfo.period,
      periodStart: extraction.companyInfo.periodStart,
      periodEnd: extraction.companyInfo.periodEnd,
      currency: `${extraction.companyInfo.currencyName}${amountUnitLabel(extraction.companyInfo.amountUnit)}`,
      currencyCode: extraction.companyInfo.currencyCode,
      perShareCurrency: extraction.companyInfo.currencyName,
      amountUnit: amountUnitLabel(extraction.companyInfo.amountUnit),
      amountScale: extraction.companyInfo.amountScale,
      reportType: extraction.companyInfo.reportType,
      quartersReported: extraction.companyInfo.quartersReported,
      industryType: extraction.companyInfo.industryType,
      isFinancialInstitution: extraction.companyInfo.isFinancialInstitution,
    },
    auditOpinion: {
      type: extraction.auditOpinion.type,
      keyAuditMatters: extraction.auditOpinion.keyAuditMatters.map((item) => item.description),
      goingConcern: extraction.auditOpinion.goingConcern,
      goingConcernDetails: extraction.auditOpinion.goingConcernDetails,
      sources: extraction.auditOpinion.sources,
    },
    keyFinancials: {
      revenue: clean(current('revenue')),
      revenuePrior: clean(prior('revenue')),
      grossProfit: clean(current('grossProfit')),
      ebit: clean(current('ebit')),
      ebitda: clean(ebitda),
      netIncome: clean(current('netIncome')),
      cfo: clean(current('cfo')),
      capex: clean(current('capex')),
      totalAssets: clean(current('totalAssets')),
      totalEquity: clean(current('totalEquity')),
      totalLiabilities: clean(current('totalLiabilities')),
      interestBearingDebt: clean(current('interestBearingDebt')),
      cash: clean(current('cash')),
      interestExpense: clean(current('interestExpense')),
    },
    ratios,
    dupontAnalysis: { netMargin, assetTurnover, equityMultiplier, roe: dupontRoe },
    redFlags,
    riskScores: {
      beneishMScore,
      beneishInterpretation: interpretations.beneishInterpretation,
      beneishMethodology: '八變數 Beneish M-Score；任一必要輸入缺失即不計分。',
      altmanZScore: altman.score,
      altmanInterpretation: interpretations.altmanInterpretation,
      altmanMethodology: altman.model,
      piotroskiFScore,
      piotroskiInterpretation: interpretations.piotroskiInterpretation,
      piotroskiMethodology: '完整九項 Piotroski 訊號；缺少任一必要輸入即不輸出總分。',
    },
    scenarios: {
      investment: {
        normalizedEbit: clean(normalizedEbit),
        normalizedEbitda: clean(normalizedEbitda),
        netDebt: clean(netDebt),
        cfoQuality,
        valuationRange,
        targetPriceRange: targetPrice,
        signals: recommendations.signals,
        recommendation: recommendations.investmentRecommendation,
      },
      credit: {
        interestCoverageNormalized: clean(normalizedInterestCoverage),
        netDebtEbitda,
        cashFlowCoverage: recommendations.cashFlowCoverage,
        riskLevel: recommendations.riskLevel,
        recommendation: recommendations.creditRecommendation,
      },
    },
    sourceFacts: extraction.facts,
    calculationAudit: {
      formulaVersion: FORMULA_VERSION,
      annualizationFactor,
      periodDays: clean(periodDays, 2)!,
      metrics,
      warnings: Array.from(new Set(warnings)),
    },
    executiveSummary: `${deterministicSummary} ${extraction.executiveSummary}`.trim(),
    detailedAnalysis: `${extraction.detailedAnalysis}\n\n計算限制：${Array.from(new Set(warnings)).join('；') || '無額外警告。'}`,
  };

  return FinancialAnalysisSchema.parse(analysis);
}
