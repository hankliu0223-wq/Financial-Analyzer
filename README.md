# Financial Analyzer｜財報深度分析工具

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Claude API](https://img.shields.io/badge/Claude_API-Anthropic-D97757)

> 上傳年報或季報 PDF，由 Claude 擷取附有頁碼與原文佐證的財務資料，再由程式使用固定公式計算財務比率、風險模型、現金流品質與估值情境。

Financial Analyzer 的核心原則是：

**AI 負責讀取與整理資料；程式負責計算。**

模型不得自行猜測缺漏數字，也不直接計算財務比率。找不到必要資料時，系統會顯示 `N/A`，並在「來源與公式」頁籤揭露計算依據與限制。

---

## 核心功能

### 1. 財報 PDF 資料擷取

- 支援年報與季報 PDF
- 支援拖曳或點擊上傳
- 單一 PDF 上限為 15MB
- 優先擷取合併財務報表資料
- 保留財報原始幣別與顯示單位
- 每筆來源資料附上：
  - PDF 頁碼
  - 報表或附註名稱
  - 原文短引
- 缺少資料時不由模型自行補值

### 2. Claude 模型選擇

| 模型 | 適合情境 |
| --- | --- |
| Claude Haiku | 快速、省費的一般分析 |
| Claude Sonnet | 品質、速度與費用的平衡 |
| Claude Opus | 較深入的重要分析 |

介面會依 PDF 大小提供費用粗估。實際 token 使用量會受到頁數、圖片、表格密度及文件結構影響，粗估結果不代表 Anthropic 最終收費。

### 3. 財務比率分析

系統會依擷取到的原始數字計算：

- **獲利能力**：毛利率、EBIT 利潤率、EBITDA 利潤率、淨利率、ROE、ROA、ROIC
- **成長能力**：營收成長率
- **流動性**：流動比率、速動比率
- **槓桿與償債能力**：負債比率、淨負債／EBITDA、利息保障倍數
- **營運效率**：DSO、DIO、DPO、現金轉換週期
- **現金流品質**：CFO／淨利、自由現金流
- **杜邦分析**：淨利率 × 資產周轉率 × 權益乘數

### 4. 量化風險模型

只有在必要輸入資料完整時才會計分：

| 模型 | 用途 |
| --- | --- |
| Beneish M-Score | 辨識可能的盈餘操縱風險 |
| Altman Z-Score | 評估財務困境與破產風險；依產業及資料條件選擇適用模型 |
| Piotroski F-Score | 評估企業基本面與財務健全程度 |

若資料不足、模型不適用或分母為零，結果會顯示 `N/A`，而不是生成看似完整但無法驗證的分數。

### 5. 審計與財務紅旗

- 審計意見類型
- 繼續經營重大不確定性
- 關鍵查核事項（KAM）
- 有來源佐證的財務紅旗
- 依高、中、低嚴重程度分類
- 資料擷取及計算限制警告

### 6. 投資與授信情境

- 常態化 EBIT／EBITDA
- 淨負債與現金流品質
- 投資情境摘要
- 授信風險情境
- 保守、基本、樂觀目標價區間
- 季報直線年化提示
- 估值方法與可信度說明

> 估值倍數是程式內建的情境假設，不是即時股價、即時同業資料或市場共識，因此不應視為買賣建議。

### 7. 可追溯輸出

分析結果分為六個頁籤：

1. 總覽
2. 財務比率
3. 現金流
4. 財務紅旗
5. 決策情境
6. 來源與公式

並支援匯出：

- Markdown 報告
- JSON 原始結果
- PDF 報告

---

## 分析流程

```mermaid
flowchart TD
    A[使用者上傳財報 PDF] --> B[瀏覽器檢查格式與 15MB 限制]
    B --> C[伺服器驗證 multipart body 與 PDF magic bytes]
    C --> D[將 PDF 傳送至 Claude API]
    D --> E[Claude Structured Outputs 擷取來源 Facts]
    E --> F[Zod Schema 驗證資料結構]
    F --> G[TypeScript 固定公式計算]
    G --> H[產生比率、風險模型與情境分析]
    H --> I[顯示來源、公式、警告與分析結果]
    I --> J[匯出 Markdown、JSON 或 PDF]
```

### 責任分工

| 工作 | 執行者 |
| --- | --- |
| 閱讀 PDF、辨識公司與期間 | Claude |
| 擷取財務原始數字 | Claude |
| 提供 PDF 頁碼與原文短引 | Claude |
| 財務比率計算 | TypeScript 程式 |
| 年化與單位換算 | TypeScript 程式 |
| Beneish、Altman、Piotroski 計分 | TypeScript 程式 |
| 估值情境計算 | TypeScript 程式 |
| 最終查核與決策 | 使用者 |

---

## 快速開始

### 系統需求

- Node.js 20.9 或以上
- npm
- Anthropic API Key

### 1. 複製專案

```bash
git clone https://github.com/hankliu0223-wq/Financial-Analyzer.git
cd Financial-Analyzer
```

### 2. 安裝套件

```bash
npm ci
```

### 3. 啟動開發伺服器

```bash
npm run dev
```

### 4. 開啟網站

在瀏覽器前往：

```text
http://localhost:3000
```

目前不需要建立 `.env` 檔案。使用者會在分析畫面中輸入自己的 Anthropic API Key。

---

## 使用方式

1. 準備年報或季報 PDF。
2. 將 PDF 拖曳到上傳區，或點擊選擇檔案。
3. 選擇 Haiku、Sonnet 或 Opus。
4. 輸入以 `sk-ant-` 開頭的 Anthropic API Key。
5. 點擊開始分析。
6. 等待資料擷取、結構驗證與公式計算完成。
7. 在結果頁檢查財務比率、紅旗、情境分析及來源證據。
8. 視需要匯出 Markdown、JSON 或 PDF。

### API Key 與費用

- API Key 不會寫入專案資料庫或永久儲存。
- API Key 與 PDF 會經由本應用程式伺服器傳送至 Anthropic API。
- Claude API 使用費由該 API Key 所屬的 Anthropic 帳戶負擔。
- 請勿在公開電腦、未受信任的部署網站或非 HTTPS 連線中輸入正式 API Key。

---

## 計算原則

### 資料不足不推測

缺少必要輸入時，系統輸出 `null`／`N/A`。這代表資料不足，並不代表數值為零。

### 百分比口徑

資料層使用小數表示百分比：

```text
0.35 = 35%
```

### 金額與單位

一般金額保留財報主要報表的顯示單位，例如元、千元或百萬元；`amountScale` 用於換算為基本貨幣單位。

### 股數與每股資料

- 流通股數及加權平均股數統一換算為實際股數。
- EPS 及目標價使用基本貨幣／股。
- 不會把金額顯示單位錯誤套用到 EPS。

### 季報年化

季報中的 ROA、ROE、資產周轉率及部分估值流量會依累計涵蓋季數進行直線年化：

```text
年化係數 = 4 ÷ 累計涵蓋季數
```

例如前三季累計數的年化係數為：

```text
4 ÷ 3
```

直線年化未反映企業季節性，因此系統會同步顯示警告。

### 估值限制

內建估值倍數只用於產生保守、基本、樂觀三種情境，不是：

- 即時市場報價
- 即時同業比較
- 券商預估共識
- 投資建議

---

## 安全與防護

目前 API 路由包含：

- 15MB PDF 上限
- Multipart request body 串流大小檢查
- PDF magic bytes 驗證
- 同源 Origin 檢查
- 不接受壓縮上傳內容
- Claude API 請求逾時
- 每 IP 頻率限制
- 每 API Key 頻率限制
- 單一執行個體併發限制
- Zod Structured Outputs 驗證
- Request ID 錯誤追蹤
- `Cache-Control: no-store`
- `X-Content-Type-Options: nosniff`
- PDF 匯出前進行 HTML escaping

### 正式環境注意事項

目前頻率限制與併發數量儲存在單一 Node.js 執行個體的記憶體中。若部署到多執行個體或 Serverless 環境，應改用：

- Redis
- 共享 KV 儲存
- 平台 WAF／Rate Limiting
- 集中式請求佇列

部署平台也必須允許 Node.js runtime、約 120 秒的執行時間，以及符合本專案需求的請求大小限制。

---

## 專案結構

```text
Financial-Analyzer/
├─ src/
│  ├─ app/
│  │  ├─ api/analyze/route.ts   # PDF 驗證、Claude API 呼叫與請求防護
│  │  ├─ results/page.tsx       # 分析結果、報告產生與檔案匯出
│  │  └─ page.tsx               # PDF 上傳、模型選擇與 API Key 輸入
│  ├─ components/               # 財務比率、紅旗、圖表及決策元件
│  ├─ lib/
│  │  ├─ calculations.ts        # 財務比率、風險模型與估值公式
│  │  ├─ prompt.ts              # Claude 財報擷取指令
│  │  ├─ rateLimit.ts           # 請求頻率限制
│  │  ├─ schema.ts              # Zod 資料結構與輸出驗證
│  │  └─ types.ts               # TypeScript 型別
│  └─ utils/                    # 顯示、格式化與輸出安全處理
├─ package.json
├─ package-lock.json
└─ README.md
```

---

## 技術棧

| 類別 | 技術 |
| --- | --- |
| 前端框架 | Next.js 16、React 19 |
| 程式語言 | TypeScript |
| 樣式 | Tailwind CSS 4 |
| AI | Anthropic Claude API |
| 結構驗證 | Zod 4、Claude Structured Outputs |
| 圖表 | Recharts |
| PDF 匯出 | html2pdf.js、DOMPurify |
| 測試 | Vitest |
| 程式碼品質 | ESLint |

---

## 品質檢查

```bash
npm test
npm run lint
npm run build
npm audit
```

建議在提交程式碼前至少執行：

```bash
npm test && npm run lint && npm run build
```

---

## 已知限制

- 財報中的複雜表格、掃描品質、特殊字型或跨頁資訊可能影響 AI 擷取結果。
- PDF 內沒有揭露的資料不會由系統自行推估。
- 財務模型可能因產業特性而不適用，例如部分金融機構不適合使用一般 Altman Z-Score。
- 目前不包含即時股價、總體經濟資料或即時同業倍數。
- 季報年化採直線外推，無法反映季節性波動。
- 估值結果高度依賴財報內容、擷取正確性及內建倍數假設。
- 分析結果儲存在瀏覽器 `sessionStorage`，關閉工作階段後可能消失。
- 部分大型或圖像密集 PDF 可能超過模型 token 或請求時間限制。

---

## 使用前必讀

本工具用於財務報表資料整理、公式化分析與研究輔助，不構成：

- 會計師查核或核閱意見
- 投資建議
- 授信核准建議
- 法律、稅務或會計專業意見
- 對財報真實性或完整性的保證

使用者應回到 PDF 原始頁面核對重要數字、會計政策、查核意見與附註，並依實際決策需求尋求合格專業人士協助。

---

## 回報問題

建立 GitHub Issue 時，建議提供：

- 使用的模型
- PDF 類型與檔案大小
- 發生問題的操作步驟
- 畫面錯誤訊息
- Request ID
- 預期結果與實際結果

請勿在 Issue 中公開：

- Anthropic API Key
- 未公開財報
- 個人資料
- 公司機密或其他敏感資訊

---

## 授權

本專案目前尚未加入 `LICENSE` 文件。若要允許他人使用、修改或散布，請先選擇並加入明確的開源授權條款。
