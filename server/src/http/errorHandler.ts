import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError, HTTP_STATUS, MESSAGES, isErrorCode } from '@quiz/shared';

// TECH_SPEC §8、§11：錯誤一律回 { error: { code, message } }
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError || (err instanceof Error && isErrorCode((err as { code?: unknown }).code))) {
    const code = (err as AppError).code;
    res.status(HTTP_STATUS[code]).json({ error: { code, message: err.message || MESSAGES[code] } });
    return;
  }
  // zod 驗證失敗、express.json() 的 JSON 解析錯誤 → 422 INVALID_INPUT
  const isJsonParseError =
    typeof err === 'object' && err !== null && (err as { type?: unknown }).type === 'entity.parse.failed';
  if (err instanceof ZodError || isJsonParseError) {
    res.status(HTTP_STATUS.INVALID_INPUT).json({ error: { code: 'INVALID_INPUT', message: MESSAGES.INVALID_INPUT } });
    return;
  }
  console.error(err);
  const message = err instanceof Error ? err.message : '發生未預期錯誤';
  res.status(500).json({ error: { code: 'INTERNAL', message } });
};
