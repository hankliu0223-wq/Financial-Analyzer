import type { FinancialAnalysis, FinancialFact } from '@/lib/types';
import { formatNumber } from '@/utils/formatters';

interface Props {
  analysis: FinancialAnalysis;
}

const FACT_LABELS: Record<FinancialFact['key'], string> = {
  revenue: '營收',
  grossProfit: '毛利',
  ebit: 'EBIT',
  ebitda: 'EBITDA',
  depreciationAmortization: '折舊攤銷',
  netIncome: '合併稅後淨利',
  netIncomeAttributable: '歸屬母公司淨利',
  cfo: '營業現金流',
  capex: '資本支出',
  totalAssets: '總資產',
  totalEquity: '權益總額',
  equityAttributable: '歸屬母公司權益',
  totalLiabilities: '總負債',
  currentAssets: '流動資產',
  currentLiabilities: '流動負債',
  inventory: '存貨',
  cash: '現金及約當現金',
  shortTermInvestments: '短期投資',
  interestBearingDebt: '有息負債',
  longTermDebt: '長期有息負債',
  interestExpense: '利息費用',
  accountsReceivable: '應收帳款',
  accountsPayable: '應付帳款',
  costOfGoodsSold: '營業成本',
  ppeNet: '不動產廠房設備淨額',
  depreciationExpense: '折舊費用',
  sgaExpense: '銷管費用',
  retainedEarnings: '保留盈餘',
  marketValueEquity: '權益市值',
  sharesOutstanding: '期末流通股數',
  weightedAverageShares: '加權平均股數',
  eps: '基本每股盈餘',
  taxExpense: '所得稅費用',
  pretaxIncome: '稅前淨利',
};

const PERIOD_LABELS: Record<FinancialFact['period'], string> = {
  current: '本期／期末',
  opening: '期初',
  priorComparable: '去年同期',
};

export default function EvidencePanel({ analysis }: Props) {
  return (
    <div className="space-y-6">
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
        <h3 className="font-semibold text-amber-900 mb-2">計算限制與假設</h3>
        {analysis.calculationAudit.warnings.length ? (
          <ul className="list-disc pl-5 space-y-1 text-sm text-amber-800">
            {analysis.calculationAudit.warnings.map((warning) => <li key={warning}>{warning}</li>)}
          </ul>
        ) : <p className="text-sm text-amber-800">沒有額外警告。</p>}
        <p className="text-xs text-amber-700 mt-3">
          公式版本 {analysis.calculationAudit.formulaVersion} · 年化係數 {analysis.calculationAudit.annualizationFactor.toFixed(3)} · 報告天數 {analysis.calculationAudit.periodDays}
        </p>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-5">
        <h3 className="font-semibold text-gray-800 mb-3">程式計算公式</h3>
        <div className="space-y-3">
          {analysis.calculationAudit.metrics.map((metric) => (
            <details key={metric.metric} className="border border-gray-200 rounded-lg p-3">
              <summary className="cursor-pointer text-sm font-medium text-gray-800">
                {metric.metric}：{metric.value === null ? 'N/A' : formatNumber(metric.value, 4)}
              </summary>
              <div className="mt-2 text-xs text-gray-600 space-y-1">
                <p><strong>公式：</strong>{metric.formula}</p>
                {metric.inputs.length > 0 && <p><strong>輸入：</strong>{metric.inputs.join('；')}</p>}
                {metric.sourceFactKeys.length > 0 && <p><strong>來源鍵：</strong>{metric.sourceFactKeys.join('、')}</p>}
              </div>
            </details>
          ))}
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-5">
        <h3 className="font-semibold text-gray-800 mb-3">PDF 原始數字與頁碼</h3>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm border-collapse">
            <thead>
              <tr className="bg-gray-50 text-left text-gray-600">
                <th className="border border-gray-200 px-3 py-2">項目</th>
                <th className="border border-gray-200 px-3 py-2">期間</th>
                <th className="border border-gray-200 px-3 py-2">數值與單位</th>
                <th className="border border-gray-200 px-3 py-2">PDF 來源</th>
              </tr>
            </thead>
            <tbody>
              {analysis.sourceFacts.map((fact) => (
                <tr key={`${fact.period}.${fact.key}`} className="align-top">
                  <td className="border border-gray-200 px-3 py-2 font-medium">{FACT_LABELS[fact.key]}</td>
                  <td className="border border-gray-200 px-3 py-2 whitespace-nowrap">{PERIOD_LABELS[fact.period]}</td>
                  <td className="border border-gray-200 px-3 py-2 whitespace-nowrap">
                    {fact.key === 'sharesOutstanding' || fact.key === 'weightedAverageShares'
                      ? `${fact.value.toLocaleString('zh-TW')} 股`
                      : fact.key === 'eps'
                        ? `${formatNumber(fact.value, 2)} ${analysis.companyInfo.perShareCurrency}／股`
                        : `${formatNumber(fact.value, 2)} ${analysis.companyInfo.currency}`}
                  </td>
                  <td className="border border-gray-200 px-3 py-2">
                    <div className="font-medium">第 {fact.source.page} 頁 · {fact.source.section}</div>
                    <div className="text-xs text-gray-500 mt-1">{fact.source.excerpt}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
