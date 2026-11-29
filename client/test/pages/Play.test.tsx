import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../../src/api';
import { Play } from '../../src/pages/Play';
import * as socket from '../../src/socket';
import * as storage from '../../src/storage';
import { apiError, LocationProbe, makeTeamView, renderRoutes } from '../helpers';

vi.mock('../../src/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api')>();
  return { ...actual, getPlayState: vi.fn() };
});
vi.mock('../../src/socket', () => ({ connectTeacher: vi.fn(), connectMember: vi.fn() }));
vi.mock('../../src/storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/storage')>();
  return { ...actual, clearMember: vi.fn(actual.clearMember) };
});

function renderPlay() {
  return render(
    renderRoutes('/play', {
      '/play': <Play />,
      '/join': <LocationProbe label="join" />,
    }),
  );
}

describe('Play 頁', () => {
  it('UT-UI-PLAY-01 無 token：導向 /join', async () => {
    renderPlay();
    expect((await screen.findByTestId('location')).textContent).toBe('join:/join');
    expect(api.getPlayState).not.toHaveBeenCalled();
  });

  it('UT-UI-PLAY-02 GET /state 回 401：clearMember 並導向 /join?room=<roomCode>', async () => {
    storage.saveMember({ token: 'tok_old', roomCode: 'K7Q2MX', memberId: 'mem_1' });
    vi.mocked(api.getPlayState).mockRejectedValue(apiError(401, 'UNAUTHORIZED'));
    renderPlay();
    expect((await screen.findByTestId('location')).textContent).toBe('join:/join?room=K7Q2MX');
    expect(storage.clearMember).toHaveBeenCalled();
    expect(storage.loadMember()).toBeNull();
  });

  it('UT-UI-PLAY-02 GET /state 回 200：顯示 TeamHeader 與「老師尚未匯入題目」並連 Socket', async () => {
    storage.saveMember({ token: 'tok_m', roomCode: 'K7Q2MX', memberId: 'mem_1' });
    vi.mocked(api.getPlayState).mockResolvedValue({ ...makeTeamView(), me: { id: 'mem_1', nickname: '小明' } });
    vi.mocked(socket.connectMember).mockReturnValue(vi.fn());
    renderPlay();
    expect((await screen.findByTestId('team-name')).textContent).toBe('第 1 組');
    expect(screen.getByTestId('my-nickname').textContent).toBe('小明');
    expect(screen.getByTestId('team-members').textContent).toBe('小明');
    expect(screen.getByTestId('phase-badge').textContent).toBe('準備中');
    expect(screen.getByText('老師尚未匯入題目')).toBeTruthy();
    expect(screen.getByText('題目匯入後會自動出現，不用重新整理')).toBeTruthy();
    expect(socket.connectMember).toHaveBeenCalledWith('tok_m', expect.any(Function), expect.any(Function));

    // team:state 取代 view，me 保留
    const onState = vi.mocked(socket.connectMember).mock.calls[0][1];
    const next = makeTeamView();
    next.team.members.push({ id: 'mem_2', nickname: '小華', online: true });
    next.session.phase = 'READY';
    act(() => onState(next));
    expect(screen.getByTestId('team-members').textContent).toBe('小明小華');
    expect(screen.getByTestId('phase-badge').textContent).toBe('等待開始');
    expect(screen.getByTestId('my-nickname').textContent).toBe('小明');
  });

  it('UT-UI-PLAY-02 本地空草稿在 1 秒內不被 team:state 覆蓋', async () => {
    const now = 1_700_000_000_000;
    vi.spyOn(Date, 'now').mockReturnValue(now);
    storage.saveMember({ token: 'tok_m', roomCode: 'K7Q2MX', memberId: 'mem_1' });
    const initial = makeTeamView();
    initial.session.phase = 'RUNNING';
    initial.questions = [{ id: 'q1', number: 1, isGroup: false, subCount: 1, subLabels: [''] }];
    initial.drafts.q1 = { answers: ['原答案'], updatedBy: '小明', updatedAt: now };
    initial.mySubmissions.q1 = {
      id: 'sub1', answers: ['原答案'], submittedBy: '小明', serverTime: now,
      status: 'withdrawn', withdrawableUntil: null,
    };
    vi.mocked(api.getPlayState).mockResolvedValue({ ...initial, me: { id: 'mem_1', nickname: '小明' } });
    vi.mocked(socket.connectMember).mockReturnValue(vi.fn());
    renderPlay();
    const input = (await screen.findByTestId('answer-input-1-1')) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');

    const next = makeTeamView();
    next.session.phase = 'RUNNING';
    next.questions = initial.questions;
    next.drafts.q1 = { answers: ['伺服器舊草稿'], updatedBy: '小明', updatedAt: now };
    next.mySubmissions.q1 = initial.mySubmissions.q1;
    const onState = vi.mocked(socket.connectMember).mock.calls[0][1];
    act(() => onState(next));
    expect(input.value).toBe('');
  });

  it('UT-UI-PLAY-02 補充（002）：匯入後 READY 顯示「等待老師開始」與「共 4 題」', async () => {
    storage.saveMember({ token: 'tok_m', roomCode: 'K7Q2MX', memberId: 'mem_1' });
    vi.mocked(api.getPlayState).mockResolvedValue({ ...makeTeamView(), me: { id: 'mem_1', nickname: '小明' } });
    vi.mocked(socket.connectMember).mockReturnValue(vi.fn());
    renderPlay();
    expect(await screen.findByText('老師尚未匯入題目')).toBeTruthy();

    const onState = vi.mocked(socket.connectMember).mock.calls[0][1];
    const next = makeTeamView();
    next.session.phase = 'READY';
    next.questions = [1, 2, 3, 4].map((n) => ({
      id: `q_${n}`, number: n, isGroup: n <= 2, subCount: n <= 2 ? 2 : 1,
      subLabels: n <= 2 ? ['（1）', '（2）'] : [''],
    }));
    act(() => onState(next));
    expect(screen.getByText('等待老師開始')).toBeTruthy();
    expect(screen.getByText('共 4 題，開始後才能作答')).toBeTruthy();
    expect(screen.queryByText('老師尚未匯入題目')).toBeNull();
    expect(screen.getByTestId('phase-badge').textContent).toBe('等待開始');
  });

  it('UT-UI-PLAY-02 Socket 回 UNAUTHORIZED：clearMember 並導向 /join?room=<roomCode>', async () => {
    storage.saveMember({ token: 'tok_m', roomCode: 'K7Q2MX', memberId: 'mem_1' });
    vi.mocked(api.getPlayState).mockResolvedValue({ ...makeTeamView(), me: { id: 'mem_1', nickname: '小明' } });
    vi.mocked(socket.connectMember).mockReturnValue(vi.fn());
    renderPlay();
    await screen.findByTestId('team-name');
    const onUnauthorized = vi.mocked(socket.connectMember).mock.calls[0][2];
    act(() => onUnauthorized());
    expect((await screen.findByTestId('location')).textContent).toBe('join:/join?room=K7Q2MX');
    expect(storage.loadMember()).toBeNull();
  });

  it('UT-UI-PLAY-02 其他錯誤顯示 error-banner', async () => {
    storage.saveMember({ token: 'tok_m', roomCode: 'K7Q2MX', memberId: 'mem_1' });
    vi.mocked(api.getPlayState).mockRejectedValue(apiError(0, 'NETWORK'));
    renderPlay();
    expect((await screen.findByTestId('error-banner')).textContent).toBe('發生未預期錯誤，請重新整理');
  });

  it('UT-UI-PLAY-03 ENDED 顯示學生結果且不顯示作答卡', async () => {
    storage.saveMember({ token: 'tok_m', roomCode: 'K7Q2MX', memberId: 'mem_1' });
    const view = makeTeamView();
    view.session.phase = 'ENDED';
    view.questions = [{ id: 'q1', number: 1, isGroup: false, subCount: 1, subLabels: [''] }];
    view.results = {
      questions: [{ questionId: 'q1', number: 1, isGroup: false, subLabels: [''], winner: null, ranking: [] }],
      scores: [{ teamId: 'team_1', teamName: '第 1 組', score: 0 }],
    };
    vi.mocked(api.getPlayState).mockResolvedValue({ ...view, me: { id: 'mem_1', nickname: '小明' } });
    vi.mocked(socket.connectMember).mockReturnValue(vi.fn());
    renderPlay();
    expect(await screen.findByTestId('student-results')).toBeTruthy();
    expect(screen.getByTestId('student-result-1')).toBeTruthy();
    expect(screen.queryByTestId('answer-card-1')).toBeNull();
  });
});
