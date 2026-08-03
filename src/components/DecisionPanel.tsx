import { FinancialAnalysis, TargetPriceRange } from '@/lib/types';
import { formatNumber, formatMultiple, riskLevelColor, riskLevelLabel } from '@/utils/formatters';

interface Props {
  analysis: FinancialAnalysis;
}

export default function DecisionPanel({ analysis }: Props) {
  const inv = analysis.scenarios.investment;
  const cred = analysis.scenarios.credit;
  const rs = analysis.riskScores;
  const currency = analysis.companyInfo.currency;
  const perShareCurrency = analysis.companyInfo.perShareCurrency;

  return (
    <div className="space-y-6">
      {/* Investment Scenario */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-5">
        <h3 className="flex items-center gap-2 font-semibold text-blue-800 mb-4">
          <span className="text-xl">📈</span>
          情境一：投資分析
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
          <Metric label="常態化 EBIT" value={inv.normalizedEbit !== null ? formatNumber(inv.normalizedEbit) : 'N/A'} unit={currency} />
          <Metric label="常態化 EBITDA" value={inv.normalizedEbitda !== null ? formatNumber(inv.normalizedEbitda) : 'N/A'} unit={currency} />
          <Metric label="淨負債" value={inv.netDebt !== null ? formatNumber(inv.netDebt) : 'N/A'} unit={currency} />
        </div>

        <div className="bg-white rounded-lg p-3 mb-3">
          <div className="text-xs text-gray-500 mb-1">現金流品質評估</div>
          <p className="text-sm text-gray-800">{inv.cfoQuality}</p>
        </div>

        <div className="bg-white rounded-lg p-3 mb-3">
          <div className="text-xs text-gray-500 mb-1">估值區間參考（同業 EV/EBITDA 7–12x）</div>
          <p className="text-sm text-gray-800">{inv.valuationRange}</p>
        </div>

        {inv.signals.length > 0 && (
          <div className="space-y-1 mb-3">
            {inv.signals.map((signal, i) => (
              <div key={i} className="flex items-start gap-2 text-sm text-gray-700">
                <span className="mt-0.5 shrink-0">{signal.includes('正面') || signal.startsWith('✓') || signal.startsWith('✅') ? '✅' : '⚠️'}</span>
                <span>{signal}</span>
              </div>
            ))}
          </div>
        )}

        {inv.targetPriceRange && (
          <TargetPriceCard tp={inv.targetPriceRange} perShareCurrency={perShareCurrency} amountCurrency={currency} />
        )}

        <div className="bg-blue-100 rounded-lg p-3">
          <div className="text-xs text-blue-700 font-medium mb-1">綜合建議</div>
          <p className="text-sm text-blue-900">{inv.recommendation}</p>
        </div>
      </div>

      {/* Credit Scenario */}
      <div className="bg-purple-50 border border-purple-200 rounded-xl p-5">
        <h3 className="flex items-center gap-2 font-semibold text-purple-800 mb-4">
          <span className="text-xl">🏦</span>
          情境二：授信評估
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
          <Metric
            label="常態化利息保障"
            value={cred.interestCoverageNormalized !== null ? formatMultiple(cred.interestCoverageNormalized) : 'N/A'}
            highlight={cred.interestCoverageNormalized === null ? undefined : cred.interestCoverageNormalized < 1.5 ? 'red' : 'green'}
          />
          <Metric
            label="淨負債 / EBITDA"
            value={cred.netDebtEbitda !== null ? formatMultiple(cred.netDebtEbitda) : 'N/A'}
            highlight={cred.netDebtEbitda === null ? undefined : cred.netDebtEbitda > 4 ? 'red' : 'green'}
          />
          <div className="bg-white rounded-lg p-3">
            <div className="text-xs text-gray-500 mb-1">風險等級</div>
            <div className={`font-bold ${riskLevelColor(cred.riskLevel)}`}>{riskLevelLabel(cred.riskLevel)}</div>
          </div>
        </div>

        <div className="bg-white rounded-lg p-3 mb-3">
          <div className="text-xs text-gray-500 mb-1">現金流覆蓋評估</div>
          <p className="text-sm text-gray-800">{cred.cashFlowCoverage}</p>
        </div>

        <div className="bg-purple-100 rounded-lg p-3">
          <div className="text-xs text-purple-700 font-medium mb-1">授信建議</div>
          <p className="text-sm text-purple-900">{cred.recommendation}</p>
        </div>
      </div>

      {/* Risk Scores */}
      <div className="bg-gray-50 border border-gray-200 rounded-xl p-5">
        <h3 className="flex items-center gap-2 font-semibold text-gray-700 mb-4">
          <span className="text-xl">🔬</span>
          量化風險模型
        </h3>
        <div className="space-y-3">
          <ScoreRow
            name="Beneish M-Score"
            description="盈餘操縱風險（> -1.78 有嫌疑）"
            score={rs.beneishMScore}
            interpretation={rs.beneishInterpretation}
            statusFn={(score) => score > -1.78 ? 'bad' : 'good'}
            formatFn={(v) => v.toFixed(2)}
          />
          <ScoreRow
            name="Altman Z-Score"
            description={rs.altmanMethodology}
            score={rs.altmanZScore}
            interpretation={rs.altmanInterpretation}
            statusFn={(score) => rs.altmanInterpretation.includes('危險') ? 'bad' : rs.altmanInterpretation.includes('灰色') ? 'warn' : score > 0 ? 'good' : 'bad'}
            formatFn={(v) => v.toFixed(2)}
          />
          <ScoreRow
            name="Piotroski F-Score"
            description="基本面強弱（7–9 強，0–3 弱）"
            score={rs.piotroskiFScore}
            interpretation={rs.piotroskiInterpretation}
            statusFn={(score) => score >= 7 ? 'good' : score >= 4 ? 'warn' : 'bad'}
            formatFn={(v) => `${v}/9`}
          />
        </div>
      </div>
    </div>
  );
}

function TargetPriceCard({
  tp,
  perShareCurrency,
  amountCurrency,
}: {
  tp: TargetPriceRange;
  perShareCurrency: string;
  amountCurrency: string;
}) {
  const hasPrice = tp.low !== null || tp.base !== null || tp.high !== null;
  const fmt = (v: number | null) => v !== null ? v.toLocaleString('zh-TW', { maximumFractionDigits: 2 }) : 'N/A';

  return (
    <div className="bg-white border border-blue-200 rounded-lg p-4 mb-3">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-xs text-gray-500 font-medium">目標價區間分析</span>
        {tp.isQuarterlyAnnualized && (
          <span className="text-xs bg-amber-100 text-amber-700 border border-amber-300 px-2 py-0.5 rounded-full font-medium">
            直線年化（Q{tp.quartersReported} 累計）
          </span>
        )}
        {!tp.isQuarterlyAnnualized && tp.quartersReported === 4 && (
          <span className="text-xs bg-emerald-100 text-emerald-700 border border-emerald-300 px-2 py-0.5 rounded-full font-medium">
            全年實際數
          </span>
        )}
      </div>

      {hasPrice ? (
        <>
          <div className="grid grid-cols-3 gap-2 mb-2">
            <div className="text-center rounded-lg bg-amber-50 border border-amber-200 p-2">
              <div className="text-xs text-amber-600 mb-1">保守</div>
              <div className="font-bold text-amber-700 text-lg">{fmt(tp.low)}</div>
            </div>
            <div className="text-center rounded-lg bg-emerald-50 border border-emerald-200 p-2 ring-2 ring-emerald-400">
              <div className="text-xs text-emerald-600 mb-1">基本</div>
              <div className="font-bold text-emerald-700 text-xl">{fmt(tp.base)}</div>
            </div>
            <div className="text-center rounded-lg bg-blue-50 border border-blue-200 p-2">
              <div className="text-xs text-blue-600 mb-1">樂觀</div>
              <div className="font-bold text-blue-700 text-lg">{fmt(tp.high)}</div>
            </div>
          </div>
          <div className="text-xs text-gray-400 mb-3 text-center">單位：{perShareCurrency}／股 · 為估值區間，非絕對價格</div>
        </>
      ) : (
        <div className="text-sm text-gray-400 mb-3">必要資料不足，未產生每股目標價</div>
      )}

      <div className="text-xs text-gray-500 mb-2">
        估值可信度：{tp.confidence === 'medium' ? '中' : tp.confidence === 'low' ? '低' : tp.confidence === 'high' ? '高' : '無法估值'}
      </div>

      {tp.methods.length > 0 && (
        <div className="bg-blue-50 rounded-lg p-2.5 mb-2 text-xs text-blue-900 space-y-1">
          {tp.methods.map(method => (
            <div key={method.method}><strong>{method.method}：</strong>{method.assumptions}</div>
          ))}
        </div>
      )}

      {/* 年化數據對照 */}
      <div className="bg-gray-50 rounded-lg p-2.5 mb-2 space-y-1">
        {(tp.annualizedEps !== null || tp.eps !== null) && (
          <div className="flex gap-4 text-xs">
            {tp.eps !== null && (
              <span className="text-gray-400">報告期EPS：<span className="text-gray-600">{fmt(tp.eps)}</span></span>
            )}
            {tp.annualizedEps !== null && (
              <span className="text-gray-400">全年預估EPS：<span className="font-semibold text-gray-700">{fmt(tp.annualizedEps)}</span></span>
            )}
          </div>
        )}
        {tp.annualizedEbitda !== null && (
          <div className="text-xs text-gray-400">
            全年預估EBITDA：<span className="font-semibold text-gray-700">{fmt(tp.annualizedEbitda)} {amountCurrency}</span>
          </div>
        )}
        {(tp.bvps !== null || tp.sharesOutstanding !== null) && (
          <div className="flex gap-4 text-xs">
            {tp.bvps !== null && <span className="text-gray-400">每股淨值：<span className="text-gray-600">{fmt(tp.bvps)}</span></span>}
            {tp.sharesOutstanding !== null && <span className="text-gray-400">流通股數：<span className="text-gray-600">{tp.sharesOutstanding.toLocaleString('zh-TW')}</span></span>}
          </div>
        )}
      </div>

      {/* 年化說明 */}
      {tp.annualizationNote && (
        <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5 mb-2">
          {tp.annualizationNote}
        </div>
      )}

      {/* 估值方法 */}
      {tp.methodology && (
        <div className="text-xs text-gray-500 bg-gray-50 rounded p-2">{tp.methodology}</div>
      )}

      {tp.warnings.length > 0 && (
        <ul className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2 mt-2 list-disc pl-5">
          {tp.warnings.map(warning => <li key={warning}>{warning}</li>)}
        </ul>
      )}
    </div>
  );
}

function Metric({ label, value, unit, highlight }: { label: string; value: string; unit?: string; highlight?: 'red' | 'green' }) {
  return (
    <div className="bg-white rounded-lg p-3">
      <div className="text-xs text-gray-500 mb-1">{label}</div>
      <div className={`font-bold ${highlight === 'red' ? 'text-red-600' : highlight === 'green' ? 'text-emerald-600' : 'text-gray-800'}`}>
        {value}
      </div>
      {unit && <div className="text-xs text-gray-400 mt-0.5">{unit}</div>}
    </div>
  );
}

function ScoreRow({
  name, description, score, interpretation, statusFn, formatFn,
}: {
  name: string;
  description: string;
  score: number | null;
  interpretation: string;
  statusFn: (score: number) => 'good' | 'warn' | 'bad';
  formatFn: (v: number) => string;
}) {
  const available = score !== null;
  const status = available ? statusFn(score) : null;
  const containerColor = status === 'bad'
    ? 'bg-red-50 border border-red-200'
    : status === 'warn'
      ? 'bg-yellow-50 border border-yellow-200'
      : status === 'good'
        ? 'bg-emerald-50 border border-emerald-200'
        : 'bg-gray-100 border border-gray-200';
  const scoreColor = status === 'bad' ? 'text-red-600' : status === 'warn' ? 'text-yellow-700' : status === 'good' ? 'text-emerald-600' : 'text-gray-400';

  return (
    <div className={`flex items-start gap-3 rounded-lg p-3 ${containerColor}`}>
      <div className="shrink-0 text-center min-w-[60px]">
        <div className={`text-xl font-bold ${scoreColor}`}>
          {available ? formatFn(score!) : 'N/A'}
        </div>
        <div className="text-xs text-gray-500 mt-0.5">{name}</div>
      </div>
      <div className="flex-1">
        <p className="text-xs text-gray-500">{description}</p>
        {available && <p className="text-sm mt-1">{interpretation}</p>}
        {!available && <p className="text-xs text-gray-400 mt-1">資料不足，無法計算</p>}
      </div>
    </div>
  );
}
