import { MESSAGES, isErrorCode } from '@quiz/shared';

// TECH_SPEC §10.6：依錯誤碼顯示 §11 的中文訊息

export const DEFAULT_ERROR_MESSAGE = '發生未預期錯誤，請重新整理';

/** 前端顯示用的錯誤 */
export interface AppErrorView { code: string; message: string }

export function messageFor(code: string): string {
  return isErrorCode(code) ? MESSAGES[code] : DEFAULT_ERROR_MESSAGE;
}

/** 把任何錯誤（ApiError 或其他）轉成畫面顯示用的錯誤 */
export function toErrorView(err: unknown): AppErrorView {
  const code = typeof err === 'object' && err !== null && typeof (err as { code?: unknown }).code === 'string'
    ? (err as { code: string }).code
    : 'UNKNOWN';
  return { code, message: messageFor(code) };
}
