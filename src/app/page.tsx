'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  BarChart3,
  PieChart,
  TrendingUp,
  UploadCloud,
  Lock,
  KeyRound,
  ShieldCheck,
  Layers,
  FileText,
  Flag,
  Lightbulb,
  CheckCircle2,
} from 'lucide-react';
import { FinancialAnalysis } from '@/lib/types';

const MODELS = [
  {
    id: 'claude-haiku-4-5-20251001',
    name: 'Haiku',
    tag: '推薦',
    tagStyle: 'bg-emerald-100 text-emerald-700',
    iconStyle: 'bg-emerald-100 text-emerald-700',
    selectedStyle: 'border-emerald-400 bg-emerald-50',
    icon: BarChart3,
    desc: '快速省費，適合一般分析',
    inputPrice: 1,
    outputPrice: 5,
  },
  {
    id: 'claude-sonnet-4-6',
    name: 'Sonnet',
    tag: '高品質',
    tagStyle: 'bg-blue-100 text-blue-700',
    iconStyle: 'bg-blue-100 text-blue-700',
    selectedStyle: 'border-blue-400 bg-blue-50',
    icon: PieChart,
    desc: '品質與費用的最佳平衡',
    inputPrice: 3,
    outputPrice: 15,
  },
  {
    id: 'claude-opus-4-6',
    name: 'Opus',
    tag: '頂級',
    tagStyle: 'bg-purple-100 text-purple-700',
    iconStyle: 'bg-purple-100 text-purple-700',
    selectedStyle: 'border-purple-400 bg-purple-50',
    icon: TrendingUp,
    desc: '最深入精確，適合重要決策',
    inputPrice: 5,
    outputPrice: 25,
  },
];

// 僅供 UI 粗估；PDF 頁面內容、圖片密度與 OCR 會使 token 數大幅變動。
function estimateCost(fileSizeMB: number, inputPrice: number, outputPrice: number): string {
  const inputTokens = fileSizeMB * 33000;
  const outputTokens = 5000;
  const cost = (inputTokens * inputPrice + outputTokens * outputPrice) / 1_000_000;
  if (cost < 0.005) return '<$0.01';
  return `~$${cost.toFixed(2)}`;
}

export default function HomePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('claude-haiku-4-5-20251001');
  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(0);

  const handleFile = useCallback((f: File) => {
    setError('');
    const isPDF = f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
    if (!isPDF) {
      setFile(null);
      setError('僅支援 PDF 格式');
      return;
    }
    if (f.size > 15 * 1024 * 1024) {
      setFile(null);
      setError(`檔案過大（${(f.size / 1024 / 1024).toFixed(1)}MB），請上傳 15MB 以下的 PDF`);
      return;
    }
    setFile(f);
  }, []);

  // 用原生 DOM 事件取代 React synthetic event（已確認原生方式可運作）
  useEffect(() => {
    const input = fileInputRef.current;
    if (!input) return;
    const onFileChange = () => {
      const f = input.files?.[0];
      if (f) handleFile(f);
    };
    input.addEventListener('change', onFileChange);
    return () => input.removeEventListener('change', onFileChange);
  }, [handleFile]);

  // 拖曳事件也用原生方式
  useEffect(() => {
    const zone = dropZoneRef.current;
    if (!zone) return;

    const onDragEnter = (e: DragEvent) => { e.preventDefault(); setIsDragging(true); };
    const onDragOver  = (e: DragEvent) => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; setIsDragging(true); };
    const onDragLeave = (e: DragEvent) => { if (!zone.contains(e.relatedTarget as Node)) setIsDragging(false); };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const f = e.dataTransfer?.files[0];
      if (f) handleFile(f);
    };

    zone.addEventListener('dragenter', onDragEnter);
    zone.addEventListener('dragover',  onDragOver);
    zone.addEventListener('dragleave', onDragLeave);
    zone.addEventListener('drop',      onDrop);
    return () => {
      zone.removeEventListener('dragenter', onDragEnter);
      zone.removeEventListener('dragover',  onDragOver);
      zone.removeEventListener('dragleave', onDragLeave);
      zone.removeEventListener('drop',      onDrop);
    };
  }, [handleFile]);

  useEffect(() => () => abortControllerRef.current?.abort(), []);

  const handleSubmit = async (e: React.BaseSyntheticEvent) => {
    e.preventDefault();
    if (!file) { setError('請選擇要分析的財報 PDF'); return; }
    if (!apiKey.trim()) { setError('請輸入 Claude API Key'); return; }
    if (!apiKey.startsWith('sk-ant-')) { setError('API Key 格式不正確，應以 sk-ant- 開頭'); return; }

    setIsAnalyzing(true);
    setError('');
    setProgress(0);

    const progressInterval = setInterval(() => {
      setProgress(p => p < 85 ? Math.min(85, p + Math.random() * 8) : p);
    }, 1500);
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestTimeout = window.setTimeout(() => controller.abort(), 115_000);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('apiKey', apiKey.trim());
      formData.append('model', model);

      const response = await fetch('/api/analyze', { method: 'POST', body: formData, signal: controller.signal });

      clearInterval(progressInterval);

      let result;
      try {
        result = await response.json();
      } catch {
        setProgress(0);
        setIsAnalyzing(false);
        if (response.status === 504 || response.status === 524) {
          setError('請求逾時，請使用較小的 PDF、改用 Haiku，或稍後重試。');
        } else {
          setError(`伺服器回傳非預期格式（HTTP ${response.status}），請稍後重試`);
        }
        return;
      }

      setProgress(100);

      if (!result.success) {
        const requestHint = result.requestId ? `（請求編號：${result.requestId}）` : '';
        setError(`${result.error || '分析失敗，請重試'}${requestHint}`);
        setIsAnalyzing(false);
        setProgress(0);
        return;
      }

      const analysis: FinancialAnalysis = result.data;
      try {
        sessionStorage.setItem('analysisResult', JSON.stringify(analysis));
      } catch {
        setError('分析已完成，但瀏覽器無法保存結果。請確認未停用網站儲存空間後重試。');
        setIsAnalyzing(false);
        setProgress(0);
        return;
      }
      router.push('/results');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (err instanceof Error && err.name === 'AbortError') {
        setError('分析超過 115 秒已自動取消，請使用較小的 PDF 或改用 Haiku。');
      } else if (msg.includes('fetch') || msg.includes('network') || msg.includes('Failed')) {
        setError('網路連線異常，請確認網路後重試');
      } else {
        setError('連線失敗，請稍後重試或改用較小的 PDF。');
      }
      setIsAnalyzing(false);
      setProgress(0);
    } finally {
      clearInterval(progressInterval);
      window.clearTimeout(requestTimeout);
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
    }
  };

  return (
    <>
      {/* Navbar */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-900 flex items-center justify-center">
              <BarChart3 className="w-4.5 h-4.5 text-white" />
            </div>
            <span className="font-bold text-slate-900">財報深度分析工具</span>
          </div>
          <nav className="hidden sm:flex items-center gap-8 text-sm text-gray-500">
            <a href="#model-select" className="hover:text-slate-900 transition-colors">分析模型</a>
            <a href="#features" className="hover:text-slate-900 transition-colors">市場洞察</a>
            <a href="#upload-card" className="hover:text-slate-900 transition-colors">使用指南</a>
          </nav>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center">
        {/* Hero */}
        <section className="w-full bg-gradient-to-b from-gray-100 via-gray-50 to-white">
          <div className="max-w-6xl mx-auto px-4 pt-16 pb-40 grid md:grid-cols-2 gap-12 items-center">
            <div>
              <h1 className="text-4xl sm:text-5xl font-bold text-slate-900 leading-tight mb-5">
                看懂財報，
                <br />
                創造價值
                <span className="text-amber-500">。</span>
              </h1>
              <p className="text-gray-500 text-lg max-w-md mb-6">
                上傳年報或季報 PDF，由 AI 擷取來源數字、程式計算財務比率，並提供可追溯的投資與授信情境
              </p>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-gray-500">
                <span className="flex items-center gap-1.5"><Layers className="w-4 h-4 text-amber-500" /> 多模型分析</span>
                <span className="flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-amber-500" /> 專業可靠</span>
                <span className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-amber-500" /> 安全隱私</span>
              </div>
            </div>

            {/* Illustration */}
            <div className="relative hidden md:block h-72">
              <div className="absolute inset-0 bg-gradient-to-br from-amber-200 via-slate-200 to-blue-200 rounded-full blur-2xl opacity-80" />
              <div className="relative -rotate-6 bg-white rounded-2xl shadow-xl border border-gray-100 p-5 w-64 mx-auto top-4">
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-7 h-7 rounded-lg bg-slate-900 flex items-center justify-center">
                    <FileText className="w-4 h-4 text-white" />
                  </div>
                  <div className="text-sm font-semibold text-slate-800">財務報表</div>
                </div>
                <div className="space-y-2 mb-5">
                  <div className="h-2 rounded-full bg-gray-100 w-full" />
                  <div className="h-2 rounded-full bg-gray-100 w-5/6" />
                  <div className="h-2 rounded-full bg-gray-100 w-4/6" />
                </div>
                <div className="flex items-end gap-1.5 h-16">
                  {[40, 65, 45, 90, 60, 75].map((h, i) => (
                    <div
                      key={i}
                      className={`flex-1 rounded-t-sm ${i === 3 ? 'bg-amber-500' : 'bg-slate-300'}`}
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              </div>
              <div className="absolute bottom-2 right-6 rotate-6 bg-white rounded-xl shadow-lg border border-gray-100 px-4 py-3 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-emerald-500" />
                <div>
                  <div className="text-sm font-bold text-slate-900">+24%</div>
                  <div className="text-[10px] text-gray-400">獲利成長</div>
                </div>
              </div>
            </div>
          </div>
        </section>

      {/* Upload Card */}
      <div id="upload-card" className="w-full max-w-xl bg-white rounded-2xl shadow-xl border border-gray-200 p-8 -mt-28 relative z-10 mx-4 scroll-mt-24">
        <form onSubmit={handleSubmit} className="space-y-6">

          {/* Drop Zone */}
          <div
            ref={dropZoneRef}
            className={[
              'relative border-2 border-dashed rounded-xl transition-colors overflow-hidden',
              isDragging ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-blue-400 hover:bg-gray-50',
              isAnalyzing ? 'opacity-60' : '',
              file ? 'border-emerald-400 bg-emerald-50' : '',
            ].join(' ')}
          >
            {/* 透明 input 覆蓋整個區域，用原生 change 事件接聽 */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf"
              disabled={isAnalyzing}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              style={{ zIndex: 10 }}
              title="點擊選擇或拖曳 PDF 到此處"
            />
            {/* 視覺內容 */}
            <div className="pointer-events-none p-8 text-center">
              {file ? (
                <div className="flex flex-col items-center gap-2">
                  <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center">
                    <svg className="w-6 h-6 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-medium text-emerald-700">{file.name}</p>
                    <p className="text-sm text-gray-400">{(file.size / 1024 / 1024).toFixed(1)} MB · 點擊重新選擇</p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3">
                  <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center">
                    <UploadCloud className="w-6 h-6 text-gray-400" strokeWidth={1.5} />
                  </div>
                  <div>
                    <p className="font-medium text-gray-700">拖曳財報 PDF 到此處，或點擊選擇檔案</p>
                    <p className="text-sm text-gray-400 mt-1">支援年報、季報 PDF · 最大 15MB</p>
                  </div>
                  <span className="inline-flex items-center gap-2 bg-slate-900 text-white text-sm font-medium px-5 py-2.5 rounded-lg mt-1">
                    選擇檔案
                  </span>
                </div>
              )}
            </div>
          </div>
          <p className="flex items-center justify-center gap-1.5 text-xs text-gray-400 -mt-3">
            <Lock className="w-3.5 h-3.5" /> 檔案僅用於分析，安全加密處理
          </p>

          {/* Model Selector */}
          <div id="model-select" className="scroll-mt-24">
            <label className="block text-sm font-medium text-gray-700 mb-2">選擇分析模型</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {MODELS.map((m) => {
                const cost = file ? estimateCost(file.size / 1024 / 1024, m.inputPrice, m.outputPrice) : null;
                const selected = model === m.id;
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => setModel(m.id)}
                    className={[
                      'relative text-left px-3 py-2.5 rounded-lg border-2 transition-colors',
                      selected ? m.selectedStyle : 'border-gray-200 hover:border-gray-300 bg-white',
                      'disabled:opacity-50',
                    ].join(' ')}
                  >
                    <div className="flex items-start justify-between mb-1.5">
                      <div className={`w-7 h-7 rounded-md flex items-center justify-center ${m.iconStyle}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className={`inline-block text-xs px-1.5 py-0.5 rounded-full font-medium ${m.tagStyle}`}>
                        {m.tag}
                      </span>
                    </div>
                    <div className="font-semibold text-sm text-gray-900">{m.name}</div>
                    <div className="text-xs text-gray-400 mt-0.5 leading-tight">{m.desc}</div>
                    {cost && (
                      <div className="text-xs font-semibold text-gray-700 mt-1.5">{cost}</div>
                    )}
                  </button>
                );
              })}
            </div>
            {file && (
              <p className="text-xs text-gray-400 mt-1.5">
                費用依檔案大小粗估（{(file.size / 1024 / 1024).toFixed(1)} MB），圖片與表格密度可能造成顯著差異
              </p>
            )}
            {file && model === 'claude-haiku-4-5-20251001' && file.size > 4.5 * 1024 * 1024 && (
              <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-1.5">
                ⚠ 此 PDF 較大，可能超出 Haiku 的 200K token 上限而失敗。建議改用 Sonnet。
              </p>
            )}
          </div>

          {/* API Key */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Claude API Key
              <a href="https://platform.claude.com/" target="_blank" rel="noopener noreferrer"
                className="ml-2 text-blue-500 hover:text-blue-700 font-normal text-xs">
                還沒有？點此申請 →
              </a>
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-ant-api03-..."
                disabled={isAnalyzing}
                className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-50 disabled:text-gray-400 font-mono"
              />
            </div>
            <p className="text-xs text-gray-400 mt-1">API Key 不會儲存；PDF 與 Key 會經本站伺服器送至 Anthropic API 進行分析</p>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
              <svg className="w-4 h-4 text-red-500 mt-0.5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
              <p className="text-sm text-red-700">{error}</p>
            </div>
          )}

          {/* Progress */}
          {isAnalyzing && (
            <div>
              <div className="flex justify-between text-xs text-gray-500 mb-1.5">
                <span>AI 正在分析財報中...</span>
                <span>{Math.round(progress)}%</span>
              </div>
              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500 rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
              </div>
              <p className="text-xs text-gray-400 mt-1.5 text-center">進度為概略估算，通常需要 30–120 秒</p>
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={isAnalyzing || !file || !apiKey}
            className="w-full py-3 bg-slate-900 hover:bg-slate-800 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-medium rounded-xl transition-colors"
          >
            {isAnalyzing ? '分析中...' : !file ? '請先選擇財報 PDF' : !apiKey ? '請先輸入 Claude API Key' : '開始分析'}
          </button>
        </form>
      </div>

        {/* Features */}
        <div id="features" className="w-full max-w-xl mx-4 mt-10 mb-16 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 scroll-mt-24">
          {[
            {
              icon: BarChart3, title: '24+ 財務比率', desc: '獲利、槓桿、效率、現金流全覆蓋',
              ring: 'border-t-blue-500', bg: 'bg-blue-100 group-hover:bg-blue-200', text: 'text-blue-700',
            },
            {
              icon: Flag, title: '紅旗偵測', desc: '自動找出盈餘管理與流動性風險',
              ring: 'border-t-rose-500', bg: 'bg-rose-100 group-hover:bg-rose-200', text: 'text-rose-700',
            },
            {
              icon: Lightbulb, title: '決策建議', desc: '投資與授信兩種情境分析',
              ring: 'border-t-amber-500', bg: 'bg-amber-100 group-hover:bg-amber-200', text: 'text-amber-700',
            },
          ].map((f) => (
            <div
              key={f.title}
              className={`group bg-white rounded-xl border border-gray-100 border-t-2 ${f.ring} p-4 sm:p-5 text-center shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-200`}
            >
              <div className={`w-12 h-12 mx-auto rounded-full flex items-center justify-center mb-2.5 transition-colors ${f.bg}`}>
                <f.icon className={`w-6 h-6 ${f.text}`} strokeWidth={1.75} />
              </div>
              <div className="font-semibold text-sm text-gray-800">{f.title}</div>
              <div className="text-xs text-gray-400 mt-1 leading-relaxed">{f.desc}</div>
            </div>
          ))}
        </div>
      </main>

      <footer className="border-t border-gray-100 py-6">
        <p className="text-center text-xs text-gray-400">© 2026 財報深度分析工具. All rights reserved.</p>
      </footer>
    </>
  );
}
