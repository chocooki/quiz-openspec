import { render, screen } from '@testing-library/react';
import type { QuestionInfo } from '@quiz/shared';
import { describe, expect, it } from 'vitest';
import { ImportSummary } from '../../src/components/ImportSummary';

const QUESTIONS_A: QuestionInfo[] = [
  { id: 'q_1', number: 1, isGroup: true, subCount: 2, subLabels: ['（1）', '（2）'] },
  { id: 'q_2', number: 2, isGroup: true, subCount: 2, subLabels: ['（1）', '（2）'] },
  { id: 'q_3', number: 3, isGroup: false, subCount: 1, subLabels: [''] },
  { id: 'q_4', number: 4, isGroup: false, subCount: 1, subLabels: [''] },
];

describe('ImportSummary', () => {
  it('UT-UI-IMPORT-02 範例 A summary：數字與固定摘要文字', () => {
    render(
      <ImportSummary
        summary={{ questionCount: 4, groupCount: 2, singleCount: 2, subQuestionCount: 4, warnings: [] }}
        questions={QUESTIONS_A}
      />,
    );
    expect(screen.getByTestId('import-question-count').textContent).toBe('4');
    expect(screen.getByTestId('import-group-count').textContent).toBe('2');
    expect(screen.getByTestId('import-summary').textContent).toContain('偵測到 4 題，其中 2 題組（共 4 子題）、2 單題');
    // 題號清單
    const chips = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(chips).toEqual(['第 1 題題組 · （1）（2）', '第 2 題題組 · （1）（2）', '第 3 題單題', '第 4 題單題']);
    expect(screen.queryByTestId('import-warning-0')).toBeNull();
  });

  it('UT-UI-IMPORT-02 補充：依序列出警告', () => {
    render(
      <ImportSummary
        summary={{
          questionCount: 5, groupCount: 0, singleCount: 5, subQuestionCount: 0,
          warnings: [
            { code: 'NON_CONSECUTIVE_NUMBERS', message: '題號不連續：缺少第 4 題。仍已匯入，請確認學習單是否正確。' },
            { code: 'SUBNO_MISMATCH', questionNumber: 2, message: '第 2 題的子題編號與列序不符，已依列序重新編號' },
          ],
        }}
        questions={[]}
      />,
    );
    expect(screen.getByTestId('import-summary').textContent).toContain('偵測到 5 題，其中 0 題組（共 0 子題）、5 單題');
    expect(screen.getByTestId('import-warning-0').textContent).toBe(
      '題號不連續：缺少第 4 題。仍已匯入，請確認學習單是否正確。',
    );
    expect(screen.getByTestId('import-warning-1').textContent).toContain('第 2 題的子題編號');
  });
});
