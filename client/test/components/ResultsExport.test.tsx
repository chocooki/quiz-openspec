import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AnswerCard } from '../../src/components/AnswerCard';
import { ExportPanel } from '../../src/components/ExportPanel';
import { ResultsTable } from '../../src/components/ResultsTable';
import { makeTeacherView } from '../helpers';

function endedView() {
  const view = makeTeacherView({ phase: 'ENDED' });
  view.questions = [
    { id: 'q1', number: 1, isGroup: false, subCount: 1, subLabels: [''], state: 'settled', windowEndsAt: null, winnerTeamId: 'team_1' },
    { id: 'q2', number: 2, isGroup: false, subCount: 1, subLabels: [''], state: 'settled', windowEndsAt: null, winnerTeamId: null },
  ];
  view.teams[0].score = 1;
  view.cells = [
    { questionId: 'q1', teamId: 'team_1', submission: { id: 's1', answers: ['A'], submittedBy: '小明', serverTime: 1, status: 'active', rank: 1, isWinner: true } },
  ];
  return view;
}

describe('004 results UI', () => {
  it('UT-UI-RES-01 顯示有得主與無得主題目的結果', () => {
    render(<ResultsTable view={endedView()} onReject={vi.fn()} />);
    expect(screen.getByTestId('result-winner-1').textContent).toContain('第 1 組');
    expect(screen.getByTestId('result-winner-2').textContent).toBe('無');
    expect((screen.getByTestId('btn-reject-2') as HTMLButtonElement).disabled).toBe(true);
  });

  it('UT-UI-RES-02 判錯按鈕呼叫對應題目 id', async () => {
    const onReject = vi.fn();
    render(<ResultsTable view={endedView()} onReject={onReject} />);
    await userEvent.setup().click(screen.getByTestId('btn-reject-1'));
    expect(onReject).toHaveBeenCalledWith('q1');
  });

  it('UT-UI-EXP-01 顯示寫回與還原完成訊息', async () => {
    const user = userEvent.setup();
    const onExport = vi.fn().mockResolvedValue(3);
    const onRestore = vi.fn().mockResolvedValue(6);
    render(<ExportPanel onExport={onExport} onRestore={onRestore} onDownload={vi.fn().mockResolvedValue(undefined)} />);
    await user.click(screen.getByTestId('btn-export-sheet'));
    expect(screen.getByTestId('export-result').textContent).toBe('已寫回 3 格');
    await user.click(screen.getByTestId('btn-restore-sheet'));
    expect(screen.getByTestId('export-result').textContent).toBe('已還原 6 格');
  });

  it('UT-UI-CARD-06 rejected 作答卡顯示判錯並停用輸入與送出', () => {
    render(<AnswerCard
      question={{ id: 'q1', number: 1, isGroup: false, subCount: 1, subLabels: [''] }}
      phase="RUNNING"
      serverNow={1}
      submission={{ id: 's1', answers: ['A'], submittedBy: '小明', serverTime: 1, status: 'rejected', withdrawableUntil: null }}
      onDraft={vi.fn()} onSubmit={vi.fn()} onWithdraw={vi.fn()}
    />);
    expect(screen.getByText('老師判定此答案錯誤')).toBeTruthy();
    expect((screen.getByTestId('answer-input-1-1') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByTestId('btn-submit-1') as HTMLButtonElement).disabled).toBe(true);
  });
});
