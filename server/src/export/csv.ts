import type { SubmissionStatus } from '@quiz/shared';

export interface CsvRow {
  questionNumber: number;
  subNo: number;
  teamName: string;
  submittedBy: string;
  answer: string;
  serverTime: number;
  rank: number | null;
  status: SubmissionStatus;
  isWinner: boolean;
}

const HEADER = '題號,子題,組別,送出者,答案,伺服器時間,順位,狀態,是否得主';
const STATUS_LABELS: Record<SubmissionStatus, string> = {
  active: '有效',
  withdrawn: '已撤回',
  rejected: '判錯',
};

function pad(value: number, length: number): string {
  return String(value).padStart(length, '0');
}

function formatServerTime(timestamp: number): string {
  const date = new Date(timestamp + 8 * 60 * 60 * 1000);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1, 2)}-${pad(date.getUTCDate(), 2)}`
    + `T${pad(date.getUTCHours(), 2)}:${pad(date.getUTCMinutes(), 2)}:${pad(date.getUTCSeconds(), 2)}`
    + `.${pad(date.getUTCMilliseconds(), 3)}+08:00`;
}

function escapeField(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[,"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function buildResultsCsv(rows: CsvRow[]): string {
  const lines = rows.map((row) => [
    String(row.questionNumber),
    String(row.subNo),
    row.teamName,
    row.submittedBy,
    row.answer,
    formatServerTime(row.serverTime),
    row.rank === null ? '' : String(row.rank),
    STATUS_LABELS[row.status],
    row.isWinner ? '是' : '否',
  ].map(escapeField).join(','));
  return `\uFEFF${[HEADER, ...lines].join('\r\n')}\r\n`;
}
