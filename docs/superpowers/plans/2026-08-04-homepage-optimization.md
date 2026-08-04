# Financial Analyzer Homepage Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the homepage into a professional trust-oriented product landing page that still supports immediate analysis, add a shareable TSMC 2025 annual-report sample, and reuse one result UI for live and sample data.

**Architecture:** Convert `src/app/page.tsx` back into a mostly server-rendered composition and isolate the upload/API workflow in a client-only `AnalysisForm`. Extract the current result-page UI and report-export logic into reusable units, then feed the same `ResultsView` from either validated `sessionStorage` data or a schema-validated static TSMC sample JSON. Keep the first release static and account-free: no database, authentication, payments, live prices, or sample catalog.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 5, Tailwind CSS 4, Zod 4, Vitest 4, Testing Library, Recharts, Lucide React, html2pdf.js, DOMPurify.

## Global Constraints

- Preserve all current live-analysis behavior, API validation, timeouts, model selection, cost estimation, error messages, and `sessionStorage.analysisResult` flow.
- The sample route is exactly `/samples/tsmc-2025` and must work without an API key, API call, or session storage.
- The sample source is TSMC's official 2025 / 民國 114 年度 annual report; do not invent, interpolate, or silently repair missing facts.
- Every sample datum must pass the existing `FinancialAnalysisSchema` and retain source page references/excerpts.
- Do not commit the source annual-report PDF; commit only the validated derived JSON.
- Homepage primary CTA text is `開始分析`; secondary CTA text is `查看台積電範例`.
- Required homepage section IDs are `features`, `sample-report`, `how-it-works`, `security`, and `upload`.
- Desktop analysis form is two-column; mobile order is PDF → model → API key → submit.
- Do not claim the product is an audit opinion, investment guarantee, or credit approval recommendation.
- Do not use unverifiable claims such as `完全匿名`, `永久刪除`, or generic `安全加密處理`.
- API key disclosure must say it is not stored in the website database, while the PDF and key pass through the site server to Anthropic.
- Keep PDF as the primary export; Markdown and JSON remain available as secondary exports.
- All interactive elements require visible focus states; mobile layouts must not horizontally overflow.
- Respect `prefers-reduced-motion`.
- Do not add user accounts, a database, payment, live prices, company search, history, admin UI, or multiple sample companies.
- Before completion run `npm test`, `npm run lint`, `npm run build`, and `npm audit`.

---

## File Map

### Create

- `vitest.config.ts` — jsdom test environment, `@` alias, setup file.
- `src/test/setup.ts` — Testing Library matchers and browser API shims.
- `src/lib/reportExport.ts` — report text/HTML generation, filenames, and browser download helper.
- `src/lib/reportExport.test.ts` — pure export helper tests.
- `src/components/results/ResultsView.tsx` — shared interactive result UI for live/sample modes.
- `src/components/results/ResultsView.test.tsx` — mode labels/actions and export behavior tests.
- `src/lib/sampleSummary.ts` — derive the small homepage-safe TSMC summary from `FinancialAnalysis`.
- `src/lib/sampleSummary.test.ts` — summary derivation tests.
- `src/data/samples/tsmc-2025.json` — validated static TSMC 2025 analysis.
- `src/data/samples/tsmc-2025.test.ts` — schema and provenance tests.
- `src/app/samples/tsmc-2025/page.tsx` — shareable sample result route.
- `src/components/home/HomeNavbar.tsx` — sticky desktop/mobile navigation.
- `src/components/home/HeroSection.tsx` — value proposition, dual CTAs, lightweight result preview.
- `src/components/home/SampleReportPreview.tsx` — TSMC summary and sample actions.
- `src/components/home/AnalysisForm.tsx` — existing upload/model/API/analyze client workflow.
- `src/components/home/AnalysisForm.test.tsx` — initial state, model labels, and validation tests.
- `src/components/home/HowItWorks.tsx` — three-step responsibility flow.
- `src/components/home/FeatureGrid.tsx` — six concrete analysis capabilities.
- `src/components/home/TrustAndReliability.tsx` — traceability, data flow, technical pipeline.
- `src/components/home/FaqSection.tsx` — four required FAQs.
- `src/components/home/FinalCta.tsx` — final conversion block.
- `src/app/page.test.tsx` — homepage anchors, copy, and CTA tests.

### Modify

- `package.json` and `package-lock.json` — add Testing Library/jsdom test dependencies.
- `src/app/results/page.tsx` — reduce to session-storage loading and `ResultsView(mode="live")`.
- `src/app/page.tsx` — compose the new server-rendered homepage.
- `src/app/globals.css` — Geist font usage, reduced-motion rules, and safe global defaults.
- `src/app/layout.tsx` — homepage-oriented metadata wording if current copy no longer matches.
- `README.md` — document the sample route and homepage workflow.

---

### Task 1: Add React Component Test Infrastructure

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`
- Create: `vitest.config.ts`
- Create: `src/test/setup.ts`
- Test: `src/test/setup-smoke.test.tsx`

**Interfaces:**
- Consumes: existing `npm test` script (`vitest run`).
- Produces: jsdom-based TSX tests with `@/*` alias resolution and Testing Library matchers.

- [ ] **Step 1: Install the focused UI test dependencies**

Run:

```bash
npm install --save-dev @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom
```

Expected: `package.json` and `package-lock.json` change; no production dependencies are added.

- [ ] **Step 2: Write the failing smoke test**

Create `src/test/setup-smoke.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

function SmokeComponent() {
  return <button aria-label="測試按鈕">開始</button>;
}

describe('test environment', () => {
  it('renders React and loads jest-dom matchers', () => {
    render(<SmokeComponent />);
    expect(screen.getByRole('button', { name: '測試按鈕' })).toBeVisible();
  });
});
```

- [ ] **Step 3: Run the smoke test and confirm the environment fails before configuration**

Run:

```bash
npm test -- src/test/setup-smoke.test.tsx
```

Expected: FAIL because the test environment is Node and/or `toBeVisible` is unavailable.

- [ ] **Step 4: Add Vitest and browser shims**

Create `vitest.config.ts`:

```ts
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
```

Create `src/test/setup.ts`:

```ts
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => cleanup());

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

Object.defineProperty(globalThis, 'ResizeObserver', {
  configurable: true,
  value: ResizeObserverMock,
});

Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }),
});
```

- [ ] **Step 5: Run the smoke test and full existing suite**

Run:

```bash
npm test -- src/test/setup-smoke.test.tsx
npm test
```

Expected: smoke test PASS; all pre-existing tests remain PASS.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json vitest.config.ts src/test/setup.ts src/test/setup-smoke.test.tsx
git commit -m "test: add React component test setup"
```

---

### Task 2: Extract Report Export Logic from the Result Page

**Files:**
- Create: `src/lib/reportExport.ts`
- Create: `src/lib/reportExport.test.ts`
- Modify: `src/app/results/page.tsx`

**Interfaces:**
- Consumes: `FinancialAnalysis`, `escapeHtml`, `sanitizeFilename`.
- Produces:
  - `generateMarkdownReport(analysis: FinancialAnalysis): string`
  - `generateHtmlForPdf(analysis: FinancialAnalysis): string`
  - `buildReportFilenames(analysis: FinancialAnalysis): { pdf: string; markdown: string; json: string }`
  - `downloadTextFile(content: string, filename: string, mimeType: string): void`

- [ ] **Step 1: Write failing pure-helper tests**

Create `src/lib/reportExport.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { FinancialAnalysisSchema } from '@/lib/schema';
import { buildReportFilenames, generateMarkdownReport } from '@/lib/reportExport';

const minimalAnalysis = FinancialAnalysisSchema.parse({
  companyInfo: {
    name: '測試／公司',
    period: '2025 年度',
    reportType: '年報',
    currency: '新台幣千元',
    perShareCurrency: '新台幣',
    industry: 'manufacturing',
    isFinancialInstitution: false,
  },
  auditOpinion: { type: '無保留意見', goingConcern: false, goingConcernDetails: null, keyAuditMatters: [] },
  keyFinancials: {
    revenue: 100, grossProfit: 60, ebit: 40, ebitda: 45, netIncome: 30,
    cfo: 35, capex: 10, cash: 50, totalAssets: 200, totalEquity: 120,
    interestBearingDebt: 20,
  },
  ratios: {
    profitability: { grossMargin: 0.6, ebitMargin: 0.4, ebitdaMargin: 0.45, netMargin: 0.3, roe: 0.25, roa: 0.15, roic: 0.2 },
    growth: { revenueGrowth: 0.1 },
    liquidity: { current: 2, quick: 1.5 },
    leverage: { debtRatio: 0.4, netDebtEbitda: -0.67, interestCoverage: 20 },
    efficiency: { dso: 30, dio: 45, dpo: 20, ccc: 55 },
    cashFlow: { cfoToNetIncome: 1.17, fcf: 25 },
  },
  dupontAnalysis: { netMargin: 0.3, assetTurnover: 0.5, equityMultiplier: 1.67, roe: 0.25 },
  redFlags: [],
  riskScores: {
    beneishMScore: -2.5,
    beneishInterpretation: '低風險',
    altmanZScore: 4,
    altmanInterpretation: '安全區',
    altmanMethodology: '製造業模型',
    piotroskiFScore: 8,
    piotroskiInterpretation: '財務健全',
  },
  scenarios: {
    investment: {
      normalizedEbit: 40,
      normalizedEbitda: 45,
      netDebt: -30,
      cfoQuality: '良好',
      valuationRange: '僅供情境分析',
      recommendation: '持續觀察',
      signals: [],
      targetPriceRange: null,
    },
    credit: {
      riskLevel: '低',
      recommendation: '維持審慎覆核',
      cashFlowCoverage: '良好',
      interestCoverageNormalized: 20,
      netDebtEbitda: -0.67,
    },
  },
  executiveSummary: '測試摘要',
  detailedAnalysis: '測試分析',
  calculationAudit: { formulaVersion: '1.0', annualizationFactor: 1, periodDays: 365, warnings: [], metrics: [] },
  sourceFacts: [],
});

describe('report export helpers', () => {
  it('creates sanitized filenames for all formats', () => {
    expect(buildReportFilenames(minimalAnalysis)).toEqual({
      pdf: '測試_公司_2025_年度_財報分析.pdf',
      markdown: '測試_公司_2025_年度_財報分析.md',
      json: '測試_公司_2025_年度_財報分析.json',
    });
  });

  it('includes company, period, and disclaimer-oriented analysis sections', () => {
    const markdown = generateMarkdownReport(minimalAnalysis);
    expect(markdown).toContain('# 測試／公司 財報深度分析報告');
    expect(markdown).toContain('2025 年度');
    expect(markdown).toContain('## 📋 執行摘要');
    expect(markdown).toContain('## 🧾 計算稽核與來源');
  });
});
```

If the schema rejects the fixture because a current field name differs, copy the exact valid object shape from existing calculation tests or a real analyzer output; do not weaken the schema or use `as FinancialAnalysis`.

- [ ] **Step 2: Run the tests and confirm the module is missing**

```bash
npm test -- src/lib/reportExport.test.ts
```

Expected: FAIL because `@/lib/reportExport` does not exist.

- [ ] **Step 3: Move the existing functions without changing report content**

Create `src/lib/reportExport.ts` by moving the existing implementations from `src/app/results/page.tsx` and adding:

```ts
import { FinancialAnalysis } from '@/lib/types';
import { sanitizeFilename } from '@/utils/formatters';

export type ReportFilenames = {
  pdf: string;
  markdown: string;
  json: string;
};

export function buildReportFilenames(analysis: FinancialAnalysis): ReportFilenames {
  const slug = sanitizeFilename(`${analysis.companyInfo.name}_${analysis.companyInfo.period}`);
  return {
    pdf: `${slug}_財報分析.pdf`,
    markdown: `${slug}_財報分析.md`,
    json: `${slug}_財報分析.json`,
  };
}

export function downloadTextFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
```

Move, export, and keep the full existing bodies of:

```ts
export function generateMarkdownReport(analysis: FinancialAnalysis): string
export function generateHtmlForPdf(analysis: FinancialAnalysis): string
```

Delete their old definitions from `src/app/results/page.tsx` and import them from `@/lib/reportExport`.

- [ ] **Step 4: Run focused and full tests**

```bash
npm test -- src/lib/reportExport.test.ts
npm test
```

Expected: PASS with unchanged report contents.

- [ ] **Step 5: Run lint and build to catch browser/server boundary errors**

```bash
npm run lint
npm run build
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/reportExport.ts src/lib/reportExport.test.ts src/app/results/page.tsx
git commit -m "refactor: extract report export helpers"
```

---

### Task 3: Extract the Shared `ResultsView`

**Files:**
- Create: `src/components/results/ResultsView.tsx`
- Create: `src/components/results/ResultsView.test.tsx`
- Modify: `src/app/results/page.tsx`

**Interfaces:**
- Consumes:
  - `analysis: FinancialAnalysis`
  - `mode: 'live' | 'sample'`
  - report-export helpers from Task 2.
- Produces:

```ts
export type ResultsMode = 'live' | 'sample';

export type ResultsViewProps = {
  analysis: FinancialAnalysis;
  mode: ResultsMode;
};

export default function ResultsView(props: ResultsViewProps): JSX.Element;
```

- [ ] **Step 1: Write failing mode tests**

Create `src/components/results/ResultsView.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ResultsView from '@/components/results/ResultsView';
import sample from '@/data/samples/tsmc-2025.json';
import { FinancialAnalysisSchema } from '@/lib/schema';

vi.mock('@/components/RatioGrid', () => ({ default: () => <div>RatioGrid</div> }));
vi.mock('@/components/RedFlagPanel', () => ({ default: () => <div>RedFlagPanel</div> }));
vi.mock('@/components/DecisionPanel', () => ({ default: () => <div>DecisionPanel</div> }));
vi.mock('@/components/EvidencePanel', () => ({ default: () => <div>EvidencePanel</div> }));
vi.mock('@/components/charts/DuPontChart', () => ({ default: () => <div>DuPontChart</div> }));
vi.mock('@/components/charts/CashFlowComparison', () => ({ default: () => <div>CashFlowComparison</div> }));

const analysis = FinancialAnalysisSchema.parse(sample);

describe('ResultsView modes', () => {
  it('shows a persistent sample label and conversion CTA in sample mode', () => {
    render(<ResultsView analysis={analysis} mode="sample" />);
    expect(screen.getByText('範例分析')).toBeVisible();
    expect(screen.getByRole('link', { name: '分析自己的財報' })).toHaveAttribute('href', '/#upload');
    expect(screen.getByRole('button', { name: '下載範例 PDF' })).toBeVisible();
  });

  it('does not show the sample label in live mode', () => {
    render(<ResultsView analysis={analysis} mode="live" />);
    expect(screen.queryByText('範例分析')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: '重新分析' })).toHaveAttribute('href', '/#upload');
  });
});
```

This test depends on Task 4's sample JSON. During Task 3, temporarily use a valid fixture copied from `src/lib/reportExport.test.ts`; replace it with the sample import after Task 4. The committed Task 3 test must not import a nonexistent path.

- [ ] **Step 2: Run the focused test and confirm `ResultsView` is missing**

```bash
npm test -- src/components/results/ResultsView.test.tsx
```

Expected: FAIL because the component does not exist.

- [ ] **Step 3: Move all presentation state and markup into `ResultsView`**

Create `src/components/results/ResultsView.tsx` with `'use client'` and move from the existing result page:

- `activeTab`
- `isPdfLoading`
- `exportError`
- PDF/Markdown/JSON handlers
- top bar
- tabs
- all six result panels
- report export actions

Keep session-storage loading out of this component.

Use this exact mode header structure:

```tsx
{mode === 'sample' && (
  <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
    <span className="font-semibold">範例分析</span>
    <span className="mx-2" aria-hidden="true">·</span>
    台積電 2025 年度財報，使用預先產生並通過 Schema 驗證的資料
  </div>
)}
```

Wrap export actions in:

```tsx
<div id="downloads" className="flex flex-wrap items-center gap-2 scroll-mt-24">
```

Use mode-specific primary actions:

```tsx
<button type="button" onClick={handleDownloadPdf}>
  {isPdfLoading ? '產生中…' : mode === 'sample' ? '下載範例 PDF' : '下載 PDF'}
</button>

<a href="/#upload">
  {mode === 'sample' ? '分析自己的財報' : '重新分析'}
</a>
```

Place Markdown and JSON actions inside a `<details>` menu labeled `其他格式`, retaining both existing download handlers.

- [ ] **Step 4: Reduce `src/app/results/page.tsx` to live-data loading**

The page should keep only router/session state and render:

```tsx
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import ResultsView from '@/components/results/ResultsView';
import { FinancialAnalysisSchema } from '@/lib/schema';
import { FinancialAnalysis } from '@/lib/types';

export default function ResultsPage() {
  const router = useRouter();
  const [analysis, setAnalysis] = useState<FinancialAnalysis | null>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const stored = sessionStorage.getItem('analysisResult');
      if (!stored) {
        router.replace('/');
        return;
      }

      const parsed = FinancialAnalysisSchema.safeParse(JSON.parse(stored));
      if (!parsed.success) {
        sessionStorage.removeItem('analysisResult');
        router.replace('/');
        return;
      }

      setAnalysis(parsed.data);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [router]);

  if (!analysis) {
    return (
      <div className="flex min-h-screen items-center justify-center" aria-label="載入分析結果">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  return <ResultsView analysis={analysis} mode="live" />;
}
```

Wrap `JSON.parse` in the existing `try/catch` behavior so malformed JSON also clears storage and redirects.

- [ ] **Step 5: Run tests, lint, and build**

```bash
npm test -- src/components/results/ResultsView.test.tsx
npm test
npm run lint
npm run build
```

Expected: PASS; live `/results` still renders all tabs and exports.

- [ ] **Step 6: Commit**

```bash
git add src/components/results/ResultsView.tsx src/components/results/ResultsView.test.tsx src/app/results/page.tsx
git commit -m "refactor: share result presentation across data sources"
```

---

### Task 4: Create and Validate the Official TSMC 2025 Sample

**Files:**
- Create: `src/data/samples/tsmc-2025.json`
- Create: `src/data/samples/tsmc-2025.test.ts`
- Create: `src/lib/sampleSummary.ts`
- Create: `src/lib/sampleSummary.test.ts`

**Interfaces:**
- Consumes: official TSMC 2025 annual report and current analyzer output.
- Produces:

```ts
export type SampleSummary = {
  companyName: string;
  period: string;
  grossMargin: number | null;
  roe: number | null;
  cfoToNetIncome: number | null;
  freeCashFlow: number | null;
  redFlagCount: number;
  highRiskFlagCount: number;
  beneishLabel: string;
  altmanLabel: string;
  piotroskiLabel: string;
  executiveSummary: string;
};

export function buildSampleSummary(analysis: FinancialAnalysis): SampleSummary;
```

- [ ] **Step 1: Obtain the authoritative source and generate one analyzer result**

Use the official annual-report page:

```text
https://investor.tsmc.com/chinese/annual-reports
```

Download `114年度公司年報` / 2025 full annual report locally, start the app, and analyze it with Sonnet. Export the resulting JSON from the existing result page.

Commands:

```bash
npm install
npm run dev
```

Do not add the PDF to Git. Save the exported analyzer JSON as `src/data/samples/tsmc-2025.json`.

- [ ] **Step 2: Manually verify the sample before coding around it**

Check the JSON against the official report for all of the following:

- company name identifies Taiwan Semiconductor Manufacturing Company / 台灣積體電路製造股份有限公司;
- period is 2025 / 民國 114 年度;
- report type is `年報`;
- currency and per-share currency match the report;
- revenue, net income, CFO, Capex, total assets, total equity, EPS, and weighted-average shares trace to cited pages;
- audit opinion and KAM text trace to the independent auditors' report;
- every `sourceFacts[*].source.page` is a positive integer;
- every `sourceFacts[*].source.excerpt` is non-empty;
- calculations do not contain quarterly annualization warnings;
- no homepage or sample narrative states that the tool provides an audit opinion or guaranteed investment conclusion.

When a generated fact is wrong, correct the analyzer/prompt/calculation code and regenerate the whole sample; do not hand-edit isolated calculated outcomes to make the sample look favorable.

- [ ] **Step 3: Write failing schema and provenance tests**

Create `src/data/samples/tsmc-2025.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import sample from '@/data/samples/tsmc-2025.json';
import { FinancialAnalysisSchema } from '@/lib/schema';

describe('TSMC 2025 sample data', () => {
  it('passes the production schema', () => {
    expect(FinancialAnalysisSchema.safeParse(sample).success).toBe(true);
  });

  it('is the complete 2025 annual report sample', () => {
    const parsed = FinancialAnalysisSchema.parse(sample);
    expect(parsed.companyInfo.name).toMatch(/台灣積體電路|台積電|TSMC/i);
    expect(parsed.companyInfo.period).toMatch(/2025|114/);
    expect(parsed.companyInfo.reportType).toBe('年報');
    expect(parsed.calculationAudit.annualizationFactor).toBe(1);
  });

  it('retains traceable source facts', () => {
    const parsed = FinancialAnalysisSchema.parse(sample);
    expect(parsed.sourceFacts.length).toBeGreaterThan(10);
    for (const fact of parsed.sourceFacts) {
      expect(fact.source.page).toBeGreaterThan(0);
      expect(fact.source.section.trim().length).toBeGreaterThan(0);
      expect(fact.source.excerpt.trim().length).toBeGreaterThan(0);
    }
  });
});
```

- [ ] **Step 4: Run the sample test and fix only real data/schema defects**

```bash
npm test -- src/data/samples/tsmc-2025.test.ts
```

Expected: PASS. A failure means the generated sample or production schema is inconsistent; inspect the exact Zod issue and regenerate/fix the source pipeline.

- [ ] **Step 5: Write failing summary derivation tests**

Create `src/lib/sampleSummary.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import sample from '@/data/samples/tsmc-2025.json';
import { FinancialAnalysisSchema } from '@/lib/schema';
import { buildSampleSummary } from '@/lib/sampleSummary';

const analysis = FinancialAnalysisSchema.parse(sample);

describe('buildSampleSummary', () => {
  it('derives homepage values from the validated sample', () => {
    const summary = buildSampleSummary(analysis);
    expect(summary.companyName).toBe(analysis.companyInfo.name);
    expect(summary.period).toBe(analysis.companyInfo.period);
    expect(summary.grossMargin).toBe(analysis.ratios.profitability.grossMargin);
    expect(summary.roe).toBe(analysis.ratios.profitability.roe);
    expect(summary.freeCashFlow).toBe(analysis.ratios.cashFlow.fcf);
    expect(summary.redFlagCount).toBe(analysis.redFlags.length);
  });

  it('truncates the homepage summary without altering the source analysis', () => {
    const summary = buildSampleSummary(analysis);
    expect(summary.executiveSummary.length).toBeLessThanOrEqual(220);
    expect(analysis.executiveSummary.length).toBeGreaterThanOrEqual(summary.executiveSummary.length);
  });
});
```

- [ ] **Step 6: Implement the pure summary builder**

Create `src/lib/sampleSummary.ts`:

```ts
import { FinancialAnalysis } from '@/lib/types';

export type SampleSummary = {
  companyName: string;
  period: string;
  grossMargin: number | null;
  roe: number | null;
  cfoToNetIncome: number | null;
  freeCashFlow: number | null;
  redFlagCount: number;
  highRiskFlagCount: number;
  beneishLabel: string;
  altmanLabel: string;
  piotroskiLabel: string;
  executiveSummary: string;
};

function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1).trimEnd()}…`;
}

export function buildSampleSummary(analysis: FinancialAnalysis): SampleSummary {
  return {
    companyName: analysis.companyInfo.name,
    period: analysis.companyInfo.period,
    grossMargin: analysis.ratios.profitability.grossMargin,
    roe: analysis.ratios.profitability.roe,
    cfoToNetIncome: analysis.ratios.cashFlow.cfoToNetIncome,
    freeCashFlow: analysis.ratios.cashFlow.fcf,
    redFlagCount: analysis.redFlags.length,
    highRiskFlagCount: analysis.redFlags.filter(flag => flag.severity === 'high').length,
    beneishLabel: analysis.riskScores.beneishInterpretation,
    altmanLabel: analysis.riskScores.altmanInterpretation,
    piotroskiLabel: analysis.riskScores.piotroskiInterpretation,
    executiveSummary: truncate(analysis.executiveSummary, 220),
  };
}
```

- [ ] **Step 7: Run focused and full tests**

```bash
npm test -- src/data/samples/tsmc-2025.test.ts src/lib/sampleSummary.test.ts
npm test
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/data/samples/tsmc-2025.json src/data/samples/tsmc-2025.test.ts src/lib/sampleSummary.ts src/lib/sampleSummary.test.ts
git commit -m "feat: add validated TSMC 2025 sample analysis"
```

---

### Task 5: Add the Shareable Sample Route

**Files:**
- Create: `src/app/samples/tsmc-2025/page.tsx`
- Modify: `src/components/results/ResultsView.test.tsx`

**Interfaces:**
- Consumes: `tsmc-2025.json`, `FinancialAnalysisSchema`, `ResultsView`.
- Produces: public route `/samples/tsmc-2025` with no browser storage dependency.

- [ ] **Step 1: Add the route contract to the result-view test**

Replace the temporary Task 3 fixture with:

```ts
import sample from '@/data/samples/tsmc-2025.json';
const analysis = FinancialAnalysisSchema.parse(sample);
```

Confirm the sample-mode test checks:

```tsx
expect(screen.getByText('範例分析')).toBeVisible();
expect(screen.getByRole('link', { name: '分析自己的財報' })).toHaveAttribute('href', '/#upload');
expect(screen.getByRole('button', { name: '下載範例 PDF' })).toBeVisible();
```

- [ ] **Step 2: Create the server route with a hard validation boundary**

Create `src/app/samples/tsmc-2025/page.tsx`:

```tsx
import type { Metadata } from 'next';
import ResultsView from '@/components/results/ResultsView';
import sample from '@/data/samples/tsmc-2025.json';
import { FinancialAnalysisSchema } from '@/lib/schema';

export const metadata: Metadata = {
  title: '台積電 2025 年度財報分析範例 | 財報深度分析工具',
  description: '查看以台積電 2025 年度財報產生的可追溯財務比率、風險模型、紅旗與決策情境範例。',
};

export default function Tsmc2025SamplePage() {
  const parsed = FinancialAnalysisSchema.safeParse(sample);

  if (!parsed.success) {
    if (process.env.NODE_ENV === 'development') {
      console.error('Invalid TSMC sample data', parsed.error.flatten());
    }

    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-slate-900">範例報告目前無法載入</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">請返回首頁或稍後再試。</p>
          <a className="mt-5 inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white" href="/">
            返回首頁
          </a>
        </div>
      </main>
    );
  }

  return <ResultsView analysis={parsed.data} mode="sample" />;
}
```

- [ ] **Step 3: Verify no storage or API dependency exists**

Search the route and shared component:

```bash
rg "sessionStorage|/api/analyze|apiKey" src/app/samples/tsmc-2025 src/components/results/ResultsView.tsx
```

Expected: no match in the sample route; `ResultsView` may contain no API or storage access.

- [ ] **Step 4: Run tests and build**

```bash
npm test -- src/data/samples/tsmc-2025.test.ts src/components/results/ResultsView.test.tsx
npm run build
```

Expected: route is statically generated or server-rendered successfully, and all tests PASS.

- [ ] **Step 5: Manually verify the route**

```bash
npm run dev
```

Open:

```text
http://localhost:3000/samples/tsmc-2025
```

Verify:

- direct navigation works in a private/incognito window;
- no API key is requested;
- `範例分析` remains visible;
- PDF download uses the TSMC company/period filename;
- `分析自己的財報` returns to `/#upload`;
- all six tabs render.

- [ ] **Step 6: Commit**

```bash
git add src/app/samples/tsmc-2025/page.tsx src/components/results/ResultsView.test.tsx
git commit -m "feat: add shareable TSMC sample report route"
```

---

### Task 6: Extract and Test the Analysis Form

**Files:**
- Create: `src/components/home/AnalysisForm.tsx`
- Create: `src/components/home/AnalysisForm.test.tsx`
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: current `/api/analyze` endpoint and `FinancialAnalysis` type.
- Produces: `<AnalysisForm />` client component with `id="upload"` on its outer section.

- [ ] **Step 1: Write failing interaction tests**

Create `src/components/home/AnalysisForm.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AnalysisForm from '@/components/home/AnalysisForm';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

describe('AnalysisForm', () => {
  beforeEach(() => push.mockReset());

  it('shows the required mobile workflow controls and starts disabled', () => {
    render(<AnalysisForm />);
    expect(screen.getByLabelText('選擇財報 PDF')).toBeVisible();
    expect(screen.getByText('Haiku')).toBeVisible();
    expect(screen.getByText('Sonnet')).toBeVisible();
    expect(screen.getByText('Opus')).toBeVisible();
    expect(screen.getByLabelText('Claude API Key')).toBeVisible();
    expect(screen.getByRole('button', { name: '請先選擇財報 PDF' })).toBeDisabled();
  });

  it('rejects a non-PDF file', async () => {
    render(<AnalysisForm />);
    const input = screen.getByLabelText('選擇財報 PDF');
    const file = new File(['text'], 'notes.txt', { type: 'text/plain' });
    await userEvent.upload(input, file, { applyAccept: false });
    expect(screen.getByText('僅支援 PDF 格式')).toBeVisible();
  });

  it('describes the actual key and PDF data flow', () => {
    render(<AnalysisForm />);
    expect(screen.getByText(/API Key 不會儲存在網站資料庫/)).toBeVisible();
    expect(screen.getByText(/PDF 與 Key 會經本站伺服器送至 Anthropic/)).toBeVisible();
  });
});
```

- [ ] **Step 2: Run the tests and confirm the component is missing**

```bash
npm test -- src/components/home/AnalysisForm.test.tsx
```

Expected: FAIL because `AnalysisForm` does not exist.

- [ ] **Step 3: Move the existing client workflow unchanged**

Create `src/components/home/AnalysisForm.tsx` with `'use client'` and move from the current homepage:

- `MODELS`
- `estimateCost`
- all file/input/drop refs
- all state
- file validation
- native drag/drop behavior
- analyze request, timeout, progress, error handling
- `sessionStorage` save and `/results` navigation

Give the file input an accessible label:

```tsx
<input
  aria-label="選擇財報 PDF"
  ref={fileInputRef}
  type="file"
  accept=".pdf,application/pdf"
  // retain the existing native event approach
/>
```

Give the API key input:

```tsx
<label htmlFor="claude-api-key">Claude API Key</label>
<input id="claude-api-key" aria-label="Claude API Key" type="password" />
```

Use this outer layout:

```tsx
<section id="upload" className="w-full scroll-mt-24 px-4 py-20">
  <div className="mx-auto max-w-6xl">
    <div className="mb-8 max-w-2xl">
      <p className="text-sm font-semibold text-blue-700">開始分析</p>
      <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">上傳你的財務報告</h2>
      <p className="mt-3 text-slate-600">選擇 PDF、分析模型與 Claude API Key，完成後進入互動式結果頁。</p>
    </div>
    <form className="grid gap-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-200/50 md:grid-cols-[1.05fr_0.95fr] md:p-8">
      <div>{/* drop zone, file state, size/type and data-flow disclosure */}</div>
      <div className="space-y-6">{/* model, key, error, progress, submit */}</div>
    </form>
  </div>
</section>
```

Do not remove any current model warning or request error branch.

Use the exact disclosure:

```tsx
<p className="text-xs leading-5 text-slate-500">
  API Key 不會儲存在網站資料庫；PDF 與 Key 會經本站伺服器送至 Anthropic API 進行分析。分析結果目前保存在此瀏覽器的工作階段中。
</p>
```

- [ ] **Step 4: Temporarily render the extracted form from the homepage**

Replace the existing form markup in `src/app/page.tsx` with:

```tsx
import AnalysisForm from '@/components/home/AnalysisForm';

// inside the page
<AnalysisForm />
```

Keep the rest of the current homepage until Task 7.

- [ ] **Step 5: Run tests and build**

```bash
npm test -- src/components/home/AnalysisForm.test.tsx
npm test
npm run lint
npm run build
```

Expected: PASS; uploading/analyzing still works.

- [ ] **Step 6: Commit**

```bash
git add src/components/home/AnalysisForm.tsx src/components/home/AnalysisForm.test.tsx src/app/page.tsx
git commit -m "refactor: isolate homepage analysis workflow"
```

---

### Task 7: Build the Hero, Navigation, and TSMC Preview

**Files:**
- Create: `src/components/home/HomeNavbar.tsx`
- Create: `src/components/home/HeroSection.tsx`
- Create: `src/components/home/SampleReportPreview.tsx`
- Modify: `src/app/page.tsx`
- Create: `src/app/page.test.tsx`

**Interfaces:**
- Consumes: `SampleSummary` built from validated sample data in the server page.
- Produces:
  - `<HomeNavbar />`
  - `<HeroSection summary={summary} />`
  - `<SampleReportPreview summary={summary} />`

- [ ] **Step 1: Write failing homepage contract tests**

Create `src/app/page.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import HomePage from '@/app/page';

vi.mock('@/components/home/AnalysisForm', () => ({
  default: () => <section id="upload">AnalysisForm</section>,
}));

describe('homepage conversion contract', () => {
  it('shows both primary paths in the first page composition', () => {
    render(<HomePage />);
    expect(screen.getAllByRole('link', { name: '開始分析' })[0]).toHaveAttribute('href', '#upload');
    expect(screen.getByRole('link', { name: '查看台積電範例' })).toHaveAttribute('href', '/samples/tsmc-2025');
  });

  it('uses the approved navigation anchors', () => {
    render(<HomePage />);
    expect(screen.getByRole('link', { name: '分析功能' })).toHaveAttribute('href', '#features');
    expect(screen.getByRole('link', { name: '範例報告' })).toHaveAttribute('href', '#sample-report');
    expect(screen.getByRole('link', { name: '運作方式' })).toHaveAttribute('href', '#how-it-works');
    expect(screen.getByRole('link', { name: '資料安全' })).toHaveAttribute('href', '#security');
  });

  it('shows a TSMC sample preview without invented metrics', () => {
    render(<HomePage />);
    expect(screen.getAllByText(/台灣積體電路|台積電|TSMC/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/2025|114/)).toBeVisible();
    expect(screen.getByText('範例資料')).toBeVisible();
  });
});
```

- [ ] **Step 2: Run the test and confirm the new structure is absent**

```bash
npm test -- src/app/page.test.tsx
```

Expected: FAIL on missing CTA/copy/anchors.

- [ ] **Step 3: Implement the static mobile-safe navbar**

Create `src/components/home/HomeNavbar.tsx` using a `<details>` mobile menu so no extra client state is required. Required links:

```tsx
const navigation = [
  { href: '#features', label: '分析功能' },
  { href: '#sample-report', label: '範例報告' },
  { href: '#how-it-works', label: '運作方式' },
  { href: '#security', label: '資料安全' },
];
```

Desktop right CTA:

```tsx
<a href="#upload" className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2">
  開始分析
</a>
```

Mobile `<summary>` must have `aria-label="開啟導覽選單"` and must not cause header wrapping at 375px.

- [ ] **Step 4: Implement the Hero with a lightweight real-data preview**

Create `src/components/home/HeroSection.tsx`:

```tsx
import { SampleSummary } from '@/lib/sampleSummary';
import { formatPercent } from '@/utils/formatters';

export default function HeroSection({ summary }: { summary: SampleSummary }) {
  return (
    <section className="overflow-hidden bg-slate-950 px-4 py-20 text-white sm:py-24">
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
        <div>
          <p className="text-sm font-semibold text-blue-300">可追溯財務分析</p>
          <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-6xl">
            更深入的財報分析，<br />更可靠的決策依據。
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300">
            從原始財報擷取可追溯的數字，以固定公式計算財務比率、風險模型，並產生投資與授信情境分析。
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a href="#upload" className="rounded-xl bg-blue-500 px-5 py-3 text-center font-semibold text-white">開始分析</a>
            <a href="/samples/tsmc-2025" className="rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-center font-semibold text-white">查看台積電範例</a>
          </div>
          <p className="mt-5 text-sm text-slate-400">支援年報與季報 PDF · 最大 15MB · 使用者自備 Claude API Key</p>
        </div>
        <div className="rounded-3xl border border-white/10 bg-white/10 p-5 shadow-2xl backdrop-blur">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold">{summary.companyName}</p>
              <p className="mt-1 text-xs text-slate-300">{summary.period}</p>
            </div>
            <span className="rounded-full bg-amber-300 px-3 py-1 text-xs font-semibold text-amber-950">範例資料</span>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Metric label="毛利率" value={formatPercent(summary.grossMargin)} />
            <Metric label="ROE" value={formatPercent(summary.roe)} />
            <Metric label="CFO／淨利" value={summary.cfoToNetIncome == null ? 'N/A' : `${summary.cfoToNetIncome.toFixed(2)}x`} />
            <Metric label="財務紅旗" value={`${summary.redFlagCount} 項`} />
          </div>
          <div className="mt-5 flex h-24 items-end gap-2" aria-label="範例分析指標視覺化">
            {[42, 68, 55, 82, 64, 76].map((height, index) => (
              <div key={index} className="flex-1 rounded-t bg-blue-300/70" style={{ height: `${height}%` }} aria-hidden="true" />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/10 p-4">
      <p className="text-xs text-slate-300">{label}</p>
      <p className="mt-2 text-xl font-bold">{value}</p>
    </div>
  );
}
```

The decorative bar heights are not labeled as financial growth and convey no invented numeric claim.

- [ ] **Step 5: Implement the detailed homepage sample preview**

Create `src/components/home/SampleReportPreview.tsx` with `id="sample-report"`, the validated summary fields, three risk-model labels, and these actions:

```tsx
<a href="/samples/tsmc-2025">查看完整互動報告</a>
<a href="/samples/tsmc-2025#downloads">下載範例 PDF</a>
```

Required visible copy:

```text
台積電完整年度財報分析範例
先檢視實際輸出，再決定是否分析自己的財報。
```

Display `summary.executiveSummary`, gross margin, ROE, CFO/net income, FCF, red-flag count, and the three interpretation labels. Use `formatNumber`/`formatPercent`; do not hard-code financial results.

- [ ] **Step 6: Compose the server homepage with validated sample data**

Replace `src/app/page.tsx` with a server component:

```tsx
import AnalysisForm from '@/components/home/AnalysisForm';
import HeroSection from '@/components/home/HeroSection';
import HomeNavbar from '@/components/home/HomeNavbar';
import SampleReportPreview from '@/components/home/SampleReportPreview';
import sample from '@/data/samples/tsmc-2025.json';
import { FinancialAnalysisSchema } from '@/lib/schema';
import { buildSampleSummary } from '@/lib/sampleSummary';

export default function HomePage() {
  const analysis = FinancialAnalysisSchema.parse(sample);
  const summary = buildSampleSummary(analysis);

  return (
    <>
      <HomeNavbar />
      <main>
        <HeroSection summary={summary} />
        <SampleReportPreview summary={summary} />
        <AnalysisForm />
      </main>
    </>
  );
}
```

Tasks 8 and 9 add the remaining sections and footer.

- [ ] **Step 7: Run focused tests, lint, and build**

```bash
npm test -- src/app/page.test.tsx src/lib/sampleSummary.test.ts
npm run lint
npm run build
```

Expected: PASS; homepage server render does not ship the full interactive result UI.

- [ ] **Step 8: Commit**

```bash
git add src/components/home/HomeNavbar.tsx src/components/home/HeroSection.tsx src/components/home/SampleReportPreview.tsx src/app/page.tsx src/app/page.test.tsx
git commit -m "feat: add trust-oriented hero and sample preview"
```

---

### Task 8: Add Product Explanation, Capabilities, Trust, and FAQ Sections

**Files:**
- Create: `src/components/home/HowItWorks.tsx`
- Create: `src/components/home/FeatureGrid.tsx`
- Create: `src/components/home/TrustAndReliability.tsx`
- Create: `src/components/home/FaqSection.tsx`
- Create: `src/components/home/FinalCta.tsx`
- Modify: `src/app/page.tsx`
- Modify: `src/app/page.test.tsx`

**Interfaces:**
- Consumes: no runtime data beyond static copy.
- Produces: all remaining approved homepage sections and IDs.

- [ ] **Step 1: Extend the failing homepage tests**

Add to `src/app/page.test.tsx`:

```tsx
it('explains the three-stage responsibility split', () => {
  render(<HomePage />);
  expect(screen.getByText('上傳財報')).toBeVisible();
  expect(screen.getByText('擷取與驗證')).toBeVisible();
  expect(screen.getByText('計算與輸出')).toBeVisible();
  expect(screen.getByText(/TypeScript 依固定公式/)).toBeVisible();
});

it('shows all six concrete analysis capabilities', () => {
  render(<HomePage />);
  for (const label of ['財務比率', '杜邦分析', '現金流分析', '紅旗偵測', '風險模型', '決策情境']) {
    expect(screen.getByText(label)).toBeVisible();
  }
  expect(screen.getByText(/Beneish、Altman、Piotroski/)).toBeVisible();
});

it('discloses data flow and limitations', () => {
  render(<HomePage />);
  expect(screen.getByText(/PDF 與 API Key 會經網站伺服器傳送至 Anthropic/)).toBeVisible();
  expect(screen.getByText(/sessionStorage/)).toBeVisible();
  expect(screen.getByText(/不構成會計師查核或核閱意見/)).toBeVisible();
});
```

- [ ] **Step 2: Run the homepage test and confirm the sections are absent**

```bash
npm test -- src/app/page.test.tsx
```

Expected: FAIL.

- [ ] **Step 3: Implement `HowItWorks`**

Create `src/components/home/HowItWorks.tsx` with `id="how-it-works"` and exactly these three cards:

```ts
const steps = [
  {
    number: '01',
    title: '上傳財報',
    description: '提供年報或季報 PDF、分析模型與 Claude API Key。前端先檢查 PDF 格式、15MB 上限與 Key 格式。',
  },
  {
    number: '02',
    title: '擷取與驗證',
    description: 'Claude 擷取財務科目、頁碼與原文短引；Structured Outputs 與 Zod 驗證資料結構，缺少資料保留 N/A。',
  },
  {
    number: '03',
    title: '計算與輸出',
    description: 'TypeScript 依固定公式計算比率，再產生紅旗、風險模型、決策情境與可匯出報告。',
  },
];
```

- [ ] **Step 4: Implement `FeatureGrid`**

Create `src/components/home/FeatureGrid.tsx` with `id="features"` and this exact data:

```ts
const features = [
  { title: '財務比率', metrics: 'ROE、ROIC、流動比率、CCC', description: '從獲利、流動性、槓桿、效率與現金流品質理解公司體質。' },
  { title: '杜邦分析', metrics: '淨利率 × 資產周轉率 × 權益乘數', description: '拆解 ROE 的真正驅動因子，避免只看單一結果。' },
  { title: '現金流分析', metrics: 'CFO、Capex、FCF、CFO／淨利', description: '比較獲利與現金流，辨識獲利品質及資本支出壓力。' },
  { title: '紅旗偵測', metrics: '盈餘品質、流動性、槓桿異常', description: '依實際數據與來源提示高、中、低嚴重性風險。' },
  { title: '風險模型', metrics: 'Beneish、Altman、Piotroski', description: '以量化模型輔助檢視盈餘操縱、破產風險與基本面強弱。' },
  { title: '決策情境', metrics: '投資、估值、授信分析', description: '把數字轉成可覆核的情境，而不是保證性結論。' },
];
```

- [ ] **Step 5: Implement `TrustAndReliability`**

Create `src/components/home/TrustAndReliability.tsx` with `id="security"` and two columns.

Required traceability bullets:

```text
重要數字保留 PDF 頁碼與原文節錄
財務比率顯示固定公式與實際計算結果
資料不足或模型不適用時顯示 N/A、限制與警告
範例與真實結果均通過 FinancialAnalysisSchema 驗證
```

Required data-flow copy:

```text
API Key 不儲存在網站資料庫。PDF 與 API Key 會經網站伺服器傳送至 Anthropic API；分析結果目前保存在瀏覽器 sessionStorage，關閉工作階段後可能消失。
```

Required technical pipeline:

```text
財報 PDF → Claude Structured Outputs → Zod Schema 驗證 → TypeScript 固定公式 → 圖表與風險模型 → 報告匯出
```

Required limitation:

```text
本工具用於研究與財務資料整理，不構成會計師查核或核閱意見、投資建議、授信核准建議或對財報真實性的保證。
```

- [ ] **Step 6: Implement the four-question FAQ**

Create `src/components/home/FaqSection.tsx` using semantic `<details>` elements with exactly these questions:

1. `API Key 會被儲存嗎？`
2. `分析一次大約需要多少費用？`
3. `為什麼部分結果可能顯示 N/A？`
4. `分析結果可以直接作為投資、授信或查核結論嗎？`

Answers must state:

- no database storage claim for the key, but server-to-Anthropic transmission;
- cost is an estimate based on file size/model and may vary with tables/images/token density;
- N/A means the report did not disclose sufficient traceable data or a formula was not applicable;
- results require source verification and professional judgment and are not direct approval/advice/audit conclusions.

- [ ] **Step 7: Implement the final CTA and compose all sections**

Create `src/components/home/FinalCta.tsx` with:

```text
準備好分析自己的財報了嗎？
先查看台積電範例，或直接上傳年報與季報開始分析。
```

Buttons:

```tsx
<a href="#upload">開始分析</a>
<a href="/samples/tsmc-2025">查看台積電範例</a>
```

Compose `src/app/page.tsx` in this exact order:

```tsx
<HomeNavbar />
<main>
  <HeroSection summary={summary} />
  <SampleReportPreview summary={summary} />
  <HowItWorks />
  <AnalysisForm />
  <FeatureGrid />
  <TrustAndReliability />
  <FaqSection />
  <FinalCta />
</main>
<footer>© 2026 財報深度分析工具</footer>
```

- [ ] **Step 8: Run tests, lint, and build**

```bash
npm test -- src/app/page.test.tsx
npm test
npm run lint
npm run build
```

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src/components/home/HowItWorks.tsx src/components/home/FeatureGrid.tsx src/components/home/TrustAndReliability.tsx src/components/home/FaqSection.tsx src/components/home/FinalCta.tsx src/app/page.tsx src/app/page.test.tsx
git commit -m "feat: add homepage product trust sections"
```

---

### Task 9: Accessibility, Responsive Polish, Metadata, Documentation, and Final Verification

**Files:**
- Modify: `src/app/globals.css`
- Modify: `src/app/layout.tsx`
- Modify: `src/components/home/*.tsx`
- Modify: `src/components/results/ResultsView.tsx`
- Modify: `README.md`

**Interfaces:**
- Consumes: all implemented homepage and result components.
- Produces: release-ready responsive and accessible first phase.

- [ ] **Step 1: Add reduced-motion and font defaults**

Update `src/app/globals.css`:

```css
@import "tailwindcss";

:root {
  --background: #ffffff;
  --foreground: #171717;
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --font-sans: var(--font-geist-sans);
}

html {
  scroll-behavior: smooth;
}

body {
  min-width: 320px;
  overflow-x: hidden;
  background: var(--background);
  color: var(--foreground);
  font-family: var(--font-geist-sans), Arial, Helvetica, sans-serif;
}

@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }

  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

- [ ] **Step 2: Standardize focus and overflow behavior**

Inspect every `<a>`, `<button>`, `<summary>`, and form control added in Tasks 5–8. Add visible focus styles:

```text
focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2
```

Add `min-w-0`, `break-words`, or `overflow-hidden` where long filenames, company names, error messages, source excerpts, and tabs can overflow. Do not hide meaningful text with fixed heights.

- [ ] **Step 3: Verify sticky offsets and section IDs**

Ensure each target section has `scroll-mt-24`:

```text
#features
#sample-report
#how-it-works
#security
#upload
#downloads
```

Verify navbar links use exactly those IDs.

- [ ] **Step 4: Update metadata**

Update `src/app/layout.tsx` metadata to:

```ts
export const metadata: Metadata = {
  title: '財報深度分析工具 | 可追溯的財務比率與風險分析',
  description: '上傳年報或季報 PDF，擷取可追溯財務數字，以固定公式計算比率、風險模型，並產生投資與授信情境分析。',
};
```

Keep `<html lang="zh-TW">`.

- [ ] **Step 5: Update README workflow documentation**

Add a concise section:

```markdown
## 首頁與範例報告

首頁提供兩條入口：

- `開始分析`：前往上傳區，使用自己的 PDF 與 Claude API Key。
- `查看台積電範例`：前往 `/samples/tsmc-2025`，不需 API Key 或 sessionStorage。

範例資料來自台積電 2025 年度官方年報，經 `FinancialAnalysisSchema` 驗證後，由與真實分析相同的 `ResultsView` 顯示。範例頁可匯出 PDF、Markdown 與 JSON，但不會呼叫 Anthropic API 或覆寫使用者的 `analysisResult`。
```

- [ ] **Step 6: Run all automated quality checks**

```bash
npm test
npm run lint
npm run build
npm audit
```

Expected:

- tests PASS;
- lint PASS;
- build PASS;
- audit reports no unresolved high/critical vulnerability. If audit reports a vulnerability, record the package/advisory, apply the smallest compatible upgrade, rerun all four commands, and do not use `npm audit fix --force` without reviewing breaking changes.

- [ ] **Step 7: Perform the responsive/manual acceptance matrix**

Run:

```bash
npm run dev
```

Verify at 375px, 768px, 1440px, and a wide desktop viewport:

- navbar does not wrap or overflow;
- Hero shows both CTAs above the fold or immediately after its copy;
- report preview uses only validated sample values;
- sample route opens directly in a private window;
- desktop form is two-column and mobile order is PDF → model → key → submit;
- sticky navigation does not cover section headings;
- long PDF filenames and error messages wrap safely;
- result tabs remain horizontally scrollable on mobile without page overflow;
- sample label is visible on every sample tab because it sits outside tab content;
- PDF export works for sample and live results;
- Markdown and JSON remain available under `其他格式`;
- keyboard-only navigation reaches all CTAs, menu items, model buttons, form fields, tabs, FAQs, and exports;
- reduced-motion OS preference removes smooth scrolling and long animations.

- [ ] **Step 8: Verify the approved scope did not expand**

Search for prohibited additions:

```bash
rg "sign in|sign up|登入|註冊|stripe|checkout|database|prisma|supabase|firebase|即時股價|company search" src package.json
```

Expected: no newly introduced account, payment, database, live-price, or search implementation.

- [ ] **Step 9: Commit**

```bash
git add src/app/globals.css src/app/layout.tsx src/components/home src/components/results/ResultsView.tsx README.md package.json package-lock.json
git commit -m "chore: polish homepage accessibility and documentation"
```

- [ ] **Step 10: Record final verification evidence**

Run and copy the terminal results into the PR or final implementation report:

```bash
git status --short
npm test
npm run lint
npm run build
npm audit
```

Expected: clean working tree after the final commit and all required checks documented.

---

## Plan Self-Review

### Spec Coverage

- Dual CTA and trust-oriented Hero: Task 7.
- TSMC 2025 full-year sample and PDF download: Tasks 4–5.
- Shared live/sample result UI: Tasks 2–3.
- Direct shareable sample URL with no API/storage dependency: Task 5.
- Desktop two-column form and mobile sequence: Task 6.
- Six concrete analysis capabilities: Task 8.
- Three-step AI/Zod/TypeScript responsibility flow: Task 8.
- Traceability, data flow, limitations, technical pipeline: Task 8.
- FAQ and final CTA: Task 8.
- Error handling for invalid sample/live data and PDF export: Tasks 3–5.
- Accessibility, reduced motion, responsive acceptance: Task 9.
- Test, lint, build, audit, and scope verification: Task 9.

### Placeholder Scan

The plan contains no `TBD`, `TODO`, `implement later`, generic error-handling instruction, or unspecified test request. The one sample-generation step is explicit: official source, model, output path, verification checklist, schema test, and regeneration rule are all defined.

### Type Consistency

- `ResultsViewProps` uses `analysis: FinancialAnalysis` and `mode: 'live' | 'sample'` everywhere.
- `buildSampleSummary` returns one `SampleSummary` consumed by both Hero and sample preview.
- Report helper names are consistent across extraction, component usage, and tests.
- Required route, IDs, CTA labels, and export anchor are identical across tasks.
