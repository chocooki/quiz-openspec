import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { TeacherView, TeamView } from '@quiz/shared';
import { describe, expect, it, vi } from 'vitest';
import { AnswerCard } from '../../src/components/AnswerCard';
import { ControlBar } from '../../src/components/ControlBar';
import { StatusGrid } from '../../src/components/StatusGrid';
import { formatAnswers, formatTime } from '../../src/format';
import { useServerClock } from '../../src/hooks/useServerClock';
import { makeSession, makeTeacherView } from '../helpers';

function question(over: Partial<TeamView['questions'][number]> = {}): TeamView['questions'][number] {
  return { id: 'q1', number: 1, isGroup: false, subCount: 1, subLabels: [''], ...over };
}

function ClockProbe({ serverNow }: { serverNow?: number }) {
  const now = useServerClock(serverNow)();
  return <output data-testid="clock">{now}</output>;
}

function WithdrawnAnswerCardProbe({ onSubmit }: { onSubmit: () => void }) {
  const [draft, setDraft] = useState<TeamView['drafts'][string]>();
  return <AnswerCard
    question={question()}
    phase="RUNNING"
    draft={draft}
    submission={{ id: 'sub1', answers: ['A'], submittedBy: '小明', serverTime: 1_000, status: 'withdrawn', withdrawableUntil: null }}
    serverNow={1_000}
    onDraft={(answers) => setDraft({ answers, updatedBy: '小明', updatedAt: 1_000 })}
    onSubmit={onSubmit}
    onWithdraw={vi.fn()}
  />;
}

function teacherView(over: Partial<TeacherView['session']> = {}): TeacherView {
  const view = makeTeacherView(over);
  view.session.phase = 'RUNNING';
  view.questions = [{ ...question(), state: 'open', windowEndsAt: null, winnerTeamId: null }];
  view.cells = [{ questionId: 'q1', teamId: 'team_1', submission: null }];
  return view;
}

describe('003 live quiz UI', () => {
  it('UT-UI-FMT-01 顯示 Asia/Taipei 的毫秒時間', () => {
    expect(formatTime(Date.UTC(2024, 0, 1, 0, 0, 1, 7))).toBe('08:00:01.007');
    expect(formatTime(Date.UTC(2024, 0, 1, 0, 0, 1, 7), false)).toBe('08:00:01');
  });

  it('UT-UI-FMT-02 依子題標籤格式化答案', () => {
    expect(formatAnswers([' A ', 'B'], question({ isGroup: true, subCount: 2, subLabels: ['（1）', '（2）'] }))).toBe('（1） A ／（2）B');
    expect(formatAnswers(['answer'], question())).toBe('answer');
  });

  it('UT-UI-CLOCK-01 以 serverNow 校正時間', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000);
    const { rerender } = render(<ClockProbe serverNow={5_000} />);
    expect(screen.getByTestId('clock').textContent).toBe('5000');
    vi.spyOn(Date, 'now').mockReturnValue(2_000);
    rerender(<ClockProbe serverNow={5_000} />);
    expect(screen.getByTestId('clock').textContent).toBe('6000');
  });

  it.each(['SETUP', 'READY', 'RUNNING', 'ENDED'] as const)('UT-UI-CTRL-01 %s 只啟用允許階段的按鈕', (phase) => {
    const onStart = vi.fn(); const onEnd = vi.fn(); const onReset = vi.fn();
    render(<ControlBar view={{ ...makeTeacherView({ phase }), session: { ...makeSession({ phase }) } }} onStart={onStart} onEnd={onEnd} onReset={onReset} />);
    expect((screen.getByTestId('btn-start') as HTMLButtonElement).disabled).toBe(phase !== 'READY');
    expect((screen.getByTestId('btn-end') as HTMLButtonElement).disabled).toBe(phase !== 'RUNNING');
    expect((screen.getByTestId('btn-reset') as HTMLButtonElement).disabled).toBe(phase !== 'ENDED');
  });

  it('UT-UI-GRID-01 顯示送出格、順位與得主', () => {
    const view = teacherView();
    view.cells[0].submission = { id: 'sub1', answers: ['A'], submittedBy: '小明', serverTime: view.serverNow, status: 'active', rank: 1, isWinner: true };
    render(<StatusGrid view={view} />);
    expect(screen.getByTestId('status-grid')).toBeTruthy();
    expect(screen.getByTestId('status-cell-1-1').textContent).toContain('★ 得主');
  });

  it('UT-UI-GRID-02 顯示公平視窗倒數與空格', () => {
    const view = teacherView();
    view.questions[0].state = 'window';
    view.questions[0].windowEndsAt = view.serverNow + 3_000;
    render(<StatusGrid view={view} />);
    expect(screen.getByTestId('question-state-1').textContent).toContain('判定中');
    expect(screen.getByTestId('status-cell-1-1').textContent).toContain('—');
  });

  it('UT-UI-CARD-01 READY 停用輸入與送出', () => {
    render(<AnswerCard question={question()} phase="READY" serverNow={1_000} onDraft={vi.fn()} onSubmit={vi.fn()} onWithdraw={vi.fn()} />);
    expect((screen.getByTestId('answer-input-1-1') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByTestId('btn-submit-1') as HTMLButtonElement).disabled).toBe(true);
  });

  it('UT-UI-CARD-02 RUNNING 未完成答案不可送出', async () => {
    render(<AnswerCard question={question({ isGroup: true, subCount: 2, subLabels: ['（1）', '（2）'] })} phase="RUNNING" serverNow={1_000} draft={{ answers: ['A', ''], updatedBy: '小明', updatedAt: 1_000 }} onDraft={vi.fn()} onSubmit={vi.fn()} onWithdraw={vi.fn()} />);
    expect((screen.getByTestId('btn-submit-1') as HTMLButtonElement).disabled).toBe(true);
    await userEvent.setup().type(screen.getByTestId('answer-input-1-2'), 'B');
  });

  it('UT-UI-CARD-03 輸入立即更新並交由父層同步', async () => {
    const onDraft = vi.fn();
    render(<AnswerCard question={question()} phase="RUNNING" serverNow={1_000} onDraft={onDraft} onSubmit={vi.fn()} onWithdraw={vi.fn()} />);
    await userEvent.setup().type(screen.getByTestId('answer-input-1-1'), 'A');
    expect(onDraft).toHaveBeenLastCalledWith(['A']);
  });

  it('UT-UI-CARD-04 active 送出顯示撤回倒數', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000);
    render(<AnswerCard question={question()} phase="RUNNING" serverNow={1_000} submission={{ id: 'sub1', answers: ['A'], submittedBy: '小明', serverTime: 1_000, status: 'active', withdrawableUntil: 11_000 }} onDraft={vi.fn()} onSubmit={vi.fn()} onWithdraw={vi.fn()} />);
    expect(screen.getByTestId('btn-withdraw-1').textContent).toContain('10 秒');
  });

  it('UT-UI-CARD-05 withdrawn 帶回答案並允許重送', () => {
    const onSubmit = vi.fn();
    render(<AnswerCard question={question()} phase="RUNNING" serverNow={1_000} submission={{ id: 'sub1', answers: ['A'], submittedBy: '小明', serverTime: 1_000, status: 'withdrawn', withdrawableUntil: null }} onDraft={vi.fn()} onSubmit={onSubmit} onWithdraw={vi.fn()} />);
    expect((screen.getByTestId('answer-input-1-1') as HTMLInputElement).value).toBe('A');
    expect((screen.getByTestId('btn-submit-1') as HTMLButtonElement).disabled).toBe(false);
    act(() => screen.getByTestId('btn-submit-1').click());
    expect(onSubmit).toHaveBeenCalled();
  });

  it('UT-UI-CARD-05 withdrawn 可清空、修改並重新送出', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<WithdrawnAnswerCardProbe onSubmit={onSubmit} />);
    const input = screen.getByTestId('answer-input-1-1') as HTMLInputElement;

    expect(input.value).toBe('A');
    await user.clear(input);
    expect(input.value).toBe('');
    expect((screen.getByTestId('btn-submit-1') as HTMLButtonElement).disabled).toBe(true);

    await user.type(input, '修改後');
    expect(input.value).toBe('修改後');
    expect((screen.getByTestId('btn-submit-1') as HTMLButtonElement).disabled).toBe(false);
    await user.click(screen.getByTestId('btn-submit-1'));
    expect(onSubmit).toHaveBeenCalledOnce();
  });
});
