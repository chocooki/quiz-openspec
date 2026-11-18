import type { ImportSummary as ImportSummaryData, QuestionInfo } from '@quiz/shared';
import { CheckIcon, WarningIcon } from './icons';

// TECH_SPEC §10.4、UI_SPEC §4.3（設計稿 T2、E4 B）：成功訊息框、警告、題號清單（只顯示題號，FR-02）

export function ImportSummary({ summary, questions }: { summary: ImportSummaryData; questions: QuestionInfo[] }) {
  return (
    <div data-testid="import-summary" className="import-summary">
      <p className="import-summary-title">
        <CheckIcon />
        <span>
          偵測到 <span data-testid="import-question-count">{summary.questionCount}</span> 題，其中{' '}
          <span data-testid="import-group-count">{summary.groupCount}</span> 題組（共 {summary.subQuestionCount}{' '}
          子題）、{summary.singleCount} 單題
        </span>
      </p>
      {summary.warnings.map((w, i) => (
        <p key={i} data-testid={`import-warning-${i}`} className="warning-box">
          <WarningIcon />
          <span>{w.message}</span>
        </p>
      ))}
      {questions.length > 0 && (
        <ul className="question-chips">
          {questions.map((q) => (
            <li key={q.id} className="question-chip">
              <strong>第 {q.number} 題</strong>
              <span className="muted">{q.isGroup ? `題組 · ${q.subLabels.join('')}` : '單題'}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
