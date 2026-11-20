import type { QuestionInfo } from '@quiz/shared';

const taipeiFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Taipei',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

export function formatTime(epochMs: number, withMilliseconds = true): string {
  const parts = taipeiFormatter.formatToParts(new Date(epochMs));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const base = `${values.hour}:${values.minute}:${values.second}`;
  return withMilliseconds ? `${base}.${String(((epochMs % 1000) + 1000) % 1000).padStart(3, '0')}` : base;
}

export function formatAnswers(answers: string[], question?: Pick<QuestionInfo, 'subLabels'>): string {
  return answers.map((answer, index) => {
    const label = question?.subLabels[index] || (answers.length > 1 ? `（${index + 1}）` : '');
    return `${label}${answer}`;
  }).join('／');
}

export const formatAnswerList = formatAnswers;
