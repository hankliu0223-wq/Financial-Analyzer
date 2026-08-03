# 部署指南

## 1. 取得 Anthropic API Key

前往 [Claude Platform](https://platform.claude.com/) 建立 API Key。此專案預設由每位使用者在畫面輸入自己的 Key，伺服器不會持久化 Key。

## 2. 部署前驗證

```bash
npm ci
npm test
npm run lint
npm run build
npm audit
```

所有命令都應成功，且 `npm audit` 不應有已知弱點。

## 3. 部署至 Vercel

1. 將專案推送至 GitHub。
2. 在 Vercel 匯入 Repository。
3. Framework Preset 選擇 Next.js，其餘使用預設值。
4. 部署後以小型公開財報完成一次端到端測試。

API Route 宣告 `maxDuration = 120` 秒，但實際上限仍取決於部署平台與方案。若平台允許的時間較短，應降低 PDF 大小或使用較快模型；不要在 UI 寫死特定方案的秒數。

## 4. 正式環境必要設定

- 全站必須使用 HTTPS，因為 PDF 與 API Key 會經應用伺服器傳送。
- 目前程式有單執行個體的記憶體 rate limit。若部署會水平擴充，應將 `src/lib/rateLimit.ts` 的儲存層替換成共享 KV/Redis，或在平台 WAF 設定 `/api/analyze` 的頻率限制。
- 保持 15MB request 限制；不要只依賴前端檢查。
- 日誌只保留 request ID 與錯誤類型，不應記錄 API Key、PDF 內容或完整 AI 回覆。
- 監控 413、429、502、504 比例，以判斷檔案大小、流量與模型逾時問題。

## 5. 隱私說明

介面應清楚告知使用者：API Key 不會儲存，但 PDF 與 Key 會透過本站後端送至 Anthropic API。機密或未公開文件是否可上傳，需遵循組織內部政策及 Anthropic 當時適用的資料條款。
