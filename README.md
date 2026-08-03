# 財報深度分析工具

上傳年報或季報 PDF，由 Claude 擷取有頁碼佐證的原始財務數字，再由伺服器以固定公式計算財務比率、風險模型、現金流與估值情境。

## 分析流程

1. 瀏覽器檢查 PDF 格式及 15MB 大小限制。
2. `/api/analyze` 以串流方式限制 multipart request body，並檢查 PDF magic bytes。
3. Claude Structured Outputs 依 Zod/JSON Schema 回傳來源 facts、頁碼、短引與質化摘要。
4. `src/lib/calculations.ts` 計算所有比率、年化、風險分數及目標價；資料不足即輸出 `null`，不由模型補值。
5. 結果頁提供「來源與公式」稽核頁籤，並可匯出 Markdown、JSON 與經 HTML escaping 的 PDF。

## 本機執行

需求：Node.js 20.9 或以上。

```bash
npm ci
npm run dev
```

開啟 `http://localhost:3000`，使用者需在畫面輸入自己的 Anthropic API Key。Key 不會持久化，但會與 PDF 一起經本站伺服器送往 Anthropic API。

## 品質檢查

```bash
npm test
npm run lint
npm run build
npm audit
```

## 重要計算口徑

- 財報百分比在資料層以小數儲存，例如 `0.35` 代表 `35%`。
- 一般金額保留財報顯示單位；`amountScale` 用於換算基本貨幣單位。
- 流通股數及加權平均股數統一為實際股數，EPS 與目標價使用基本貨幣／股。
- 季報 ROA、ROE、資產週轉與估值流量使用累計季數直線年化，並明確顯示季節性警告。
- Beneish、Altman、Piotroski 只有在必要輸入完整時才計分。
- 估值倍數是程式內建情境，不是即時市場或同業報價，因此最高只標示「中」可信度。

## 防護邊界

- API 具 request body 上限、PDF 內容檢查、同源檢查、逾時、每 IP／API Key 頻率限制與單執行個體併發限制。
- 目前 rate limit 儲存在單一 Node.js 執行個體記憶體。多執行個體正式環境應改接共享 KV/Redis 或平台 WAF。
- 本工具提供可追溯的公式化分析，但不取代會計師查核、即時市場資料或個別投資／授信專業判斷。
