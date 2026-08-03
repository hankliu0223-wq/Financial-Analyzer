import { DuPontAnalysis } from '@/lib/types';
import { formatPercent, formatMultiple } from '@/utils/formatters';

interface Props {
  data: DuPontAnalysis;
}

export default function DuPontChart({ data }: Props) {
  return (
    <div className="space-y-4">
      {/* Formula Display */}
      <div className="flex items-center justify-center gap-2 flex-wrap text-sm">
        <div className="text-center bg-blue-50 px-3 py-2 rounded-lg">
          <div className="text-xs text-gray-500 mb-0.5">淨利率</div>
          <div className="font-bold text-blue-700">{formatPercent(data.netMargin)}</div>
        </div>
        <span className="text-gray-400 font-bold text-lg">×</span>
        <div className="text-center bg-purple-50 px-3 py-2 rounded-lg">
          <div className="text-xs text-gray-500 mb-0.5">資產週轉率</div>
          <div className="font-bold text-purple-700">{formatMultiple(data.assetTurnover, 3)}</div>
        </div>
        <span className="text-gray-400 font-bold text-lg">×</span>
        <div className="text-center bg-pink-50 px-3 py-2 rounded-lg">
          <div className="text-xs text-gray-500 mb-0.5">權益乘數</div>
          <div className="font-bold text-pink-700">{formatMultiple(data.equityMultiplier)}</div>
        </div>
        <span className="text-gray-400 font-bold text-lg">=</span>
        <div className="text-center bg-emerald-50 px-3 py-2 rounded-lg">
          <div className="text-xs text-gray-500 mb-0.5">ROE</div>
          <div className="font-bold text-emerald-700">{formatPercent(data.roe)}</div>
        </div>
      </div>

      <p className="text-xs text-gray-400 text-center">
        三項因子單位不同，因此不以同一座標軸比較；公式結果可在「來源與公式」頁籤核對。
      </p>
    </div>
  );
}
