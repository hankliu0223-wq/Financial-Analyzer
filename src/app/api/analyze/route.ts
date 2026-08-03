import { randomUUID } from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { buildFinancialAnalysis } from '@/lib/calculations';
import { ANALYSIS_PROMPT } from '@/lib/prompt';
import { ReportExtractionSchema } from '@/lib/schema';
import { checkRateLimit } from '@/lib/rateLimit';

export const runtime = 'nodejs';
export const maxDuration = 120;

const MAX_FILE_SIZE = 15 * 1024 * 1024;
const MAX_MULTIPART_SIZE = MAX_FILE_SIZE + 512 * 1024;
const ANTHROPIC_TIMEOUT_MS = 105_000;
const VALID_MODELS = ['claude-haiku-4-5-20251001', 'claude-sonnet-4-6', 'claude-opus-4-6'] as const;

let activeAnalyses = 0;
const MAX_CONCURRENT_ANALYSES = 2;

class PayloadTooLargeError extends Error {}

function clientIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')
    || 'unknown';
}

function responseHeaders(requestId: string, extra?: HeadersInit): HeadersInit {
  return {
    'Cache-Control': 'no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    'X-Request-Id': requestId,
    ...extra,
  };
}

function jsonError(requestId: string, error: string, status: number, extraHeaders?: HeadersInit) {
  return NextResponse.json(
    { success: false, error, requestId },
    { status, headers: responseHeaders(requestId, extraHeaders) },
  );
}

async function readMultipartFormData(request: NextRequest): Promise<FormData> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('multipart/form-data;')) {
    throw new TypeError('INVALID_CONTENT_TYPE');
  }

  const declaredLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_MULTIPART_SIZE) {
    throw new PayloadTooLargeError();
  }
  if (!request.body) throw new TypeError('EMPTY_BODY');

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > MAX_MULTIPART_SIZE) {
        await reader.cancel('request body too large');
        throw new PayloadTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new Response(body, { headers: { 'content-type': contentType } }).formData();
}

function isPdfBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 5) return false;
  const headerWindow = new TextDecoder('latin1').decode(bytes.slice(0, Math.min(bytes.byteLength, 1_024)));
  return headerWindow.includes('%PDF-');
}

export async function POST(request: NextRequest) {
  const requestId = randomUUID();
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).host !== request.nextUrl.host) {
        return jsonError(requestId, '不允許跨網站提交分析請求。', 403);
      }
    } catch {
      return jsonError(requestId, 'Origin 標頭格式不正確。', 400);
    }
  }
  const contentEncoding = request.headers.get('content-encoding');
  if (contentEncoding && contentEncoding !== 'identity') {
    return jsonError(requestId, '不支援壓縮的上傳請求。', 415);
  }
  const ipLimit = checkRateLimit('analyze-ip', clientIp(request), { limit: 6, windowMs: 10 * 60 * 1_000 });
  if (!ipLimit.allowed) {
    return jsonError(requestId, '請求過於頻繁，請稍後再試。', 429, {
      'Retry-After': String(ipLimit.retryAfterSeconds),
      'X-RateLimit-Limit': String(ipLimit.limit),
      'X-RateLimit-Remaining': String(ipLimit.remaining),
    });
  }

  if (activeAnalyses >= MAX_CONCURRENT_ANALYSES) {
    return jsonError(requestId, '伺服器正在處理其他財報，請稍後再試。', 503, { 'Retry-After': '15' });
  }

  let acquiredSlot = false;
  try {
    const formData = await readMultipartFormData(request);
    const fileEntry = formData.get('file');
    const apiKeyEntry = formData.get('apiKey');
    const modelEntry = formData.get('model');
    const file = fileEntry instanceof File ? fileEntry : null;
    const apiKey = typeof apiKeyEntry === 'string' ? apiKeyEntry.trim() : '';
    const modelParam = typeof modelEntry === 'string' ? modelEntry : '';
    const selectedModel = VALID_MODELS.includes(modelParam as typeof VALID_MODELS[number])
      ? modelParam as typeof VALID_MODELS[number]
      : 'claude-sonnet-4-6';

    if (!file) return jsonError(requestId, '請上傳財報檔案。', 400);
    if (!apiKey.startsWith('sk-ant-') || apiKey.length > 256) {
      return jsonError(requestId, 'Claude API Key 格式不正確。', 400);
    }
    if (file.size > MAX_FILE_SIZE) {
      return jsonError(requestId, `檔案大小超過 15MB 限制（目前：${(file.size / 1024 / 1024).toFixed(1)}MB）。`, 413);
    }

    const keyLimit = checkRateLimit('analyze-key', apiKey, { limit: 12, windowMs: 60 * 60 * 1_000 });
    if (!keyLimit.allowed) {
      return jsonError(requestId, '此 API Key 的分析頻率過高，請稍後再試。', 429, {
        'Retry-After': String(keyLimit.retryAfterSeconds),
        'X-RateLimit-Limit': String(keyLimit.limit),
        'X-RateLimit-Remaining': String(keyLimit.remaining),
      });
    }

    const arrayBuffer = await file.arrayBuffer();
    const pdfBytes = new Uint8Array(arrayBuffer);
    const hasPdfType = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!hasPdfType || !isPdfBytes(pdfBytes)) {
      return jsonError(requestId, '檔案內容不是有效的 PDF。', 400);
    }

    activeAnalyses += 1;
    acquiredSlot = true;
    const client = new Anthropic({ apiKey, timeout: ANTHROPIC_TIMEOUT_MS, maxRetries: 1 });
    const message = await client.messages.parse({
      model: selectedModel,
      max_tokens: 12_000,
      messages: [{
        role: 'user',
        content: [
          {
            type: 'document',
            source: {
              type: 'base64',
              media_type: 'application/pdf',
              data: Buffer.from(pdfBytes).toString('base64'),
            },
          },
          { type: 'text', text: ANALYSIS_PROMPT },
        ],
      }],
      output_config: { format: zodOutputFormat(ReportExtractionSchema) },
    }, {
      timeout: ANTHROPIC_TIMEOUT_MS,
      maxRetries: 1,
      signal: request.signal,
    });

    if (message.stop_reason === 'max_tokens') {
      return jsonError(requestId, 'AI 輸出達到長度上限，請改用較精簡的財報版本。', 502);
    }
    if (message.stop_reason === 'refusal') {
      return jsonError(requestId, 'AI 無法處理此文件內容，請確認 PDF 後重試。', 422);
    }

    const extraction = ReportExtractionSchema.safeParse(message.parsed_output);
    if (!extraction.success) {
      console.error(`[${requestId}] Structured extraction validation failed`, extraction.error.issues.map((issue) => issue.path.join('.')));
      return jsonError(requestId, 'AI 回傳資料未通過結構驗證，請重試。', 502);
    }

    const analysis = buildFinancialAnalysis(extraction.data);
    return NextResponse.json(
      { success: true, data: analysis, requestId },
      { headers: responseHeaders(requestId) },
    );
  } catch (error: unknown) {
    if (error instanceof PayloadTooLargeError) {
      return jsonError(requestId, '請求內容超過 15MB PDF 上傳限制。', 413);
    }
    if (error instanceof TypeError && error.message === 'INVALID_CONTENT_TYPE') {
      return jsonError(requestId, '請求格式必須是 multipart/form-data。', 415);
    }
    if (error instanceof z.ZodError) {
      console.error(`[${requestId}] Internal analysis schema validation failed`, error.issues.map((issue) => issue.path.join('.')));
      return jsonError(requestId, '財務計算結果未通過完整性驗證。', 500);
    }

    const status = error && typeof error === 'object' && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : 0;
    console.error(`[${requestId}] Analysis failed`, {
      name: error instanceof Error ? error.name : 'UnknownError',
      status,
    });

    if (status === 401) return jsonError(requestId, 'API Key 無效，請確認金鑰與帳戶狀態。', 401);
    if (status === 429) return jsonError(requestId, 'Claude API 額度或頻率已達上限，請稍後再試。', 429);
    if (status === 413) return jsonError(requestId, 'PDF 對模型而言過大，請使用精簡版本。', 413);
    if (status === 400) return jsonError(requestId, 'Claude API 無法處理此 PDF；請嘗試較高階模型或精簡文件。', 400);
    if (error instanceof Error && (error.name === 'AbortError' || error.name === 'APIConnectionTimeoutError')) {
      return jsonError(requestId, '分析逾時，請改用較小 PDF 或稍後重試。', 504);
    }
    return jsonError(requestId, '分析失敗，請稍後重試；如持續發生，請提供請求編號給維護者。', 500);
  } finally {
    if (acquiredSlot) activeAnalyses = Math.max(0, activeAnalyses - 1);
  }
}
