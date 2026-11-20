import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ImportSummary, TeacherView } from '@quiz/shared';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../../src/api';
import { TeacherDashboard } from '../../src/pages/TeacherDashboard';
import * as socket from '../../src/socket';
import * as storage from '../../src/storage';
import { apiError, LocationProbe, makeTeacherView, renderRoutes } from '../helpers';

vi.mock('../../src/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api')>();
  return {
    ...actual,
    login: vi.fn(),
    getCurrentSession: vi.fn(),
    getSession: vi.fn(),
    createSession: vi.fn(),
    updateSettings: vi.fn(),
    importSheet: vi.fn(),
    getPublicInfo: vi.fn(),
    joinSession: vi.fn(),
    getPlayState: vi.fn(),
  };
});
vi.mock('../../src/socket', () => ({ connectTeacher: vi.fn(), connectMember: vi.fn() }));
vi.mock('../../src/storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/storage')>();
  return { ...actual, clearTeacher: vi.fn(actual.clearTeacher) };
});

const API_FNS = ['login', 'getCurrentSession', 'getSession', 'createSession', 'updateSettings',
  'getPublicInfo', 'joinSession', 'getPlayState'] as const;

const SUMMARY_A: ImportSummary = { questionCount: 4, groupCount: 2, singleCount: 2, subQuestionCount: 4, warnings: [] };

function makeReadyView(): TeacherView {
  const view = makeTeacherView({ phase: 'READY', spreadsheetId: 'fixture-template-a', sheetTitle: '學習單' });
  const q = (n: number, isGroup: boolean) => ({
    id: `q_${n}`, number: n, isGroup, subCount: isGroup ? 2 : 1,
    subLabels: isGroup ? ['（1）', '（2）'] : [''],
    state: 'open' as const, windowEndsAt: null, winnerTeamId: null,
  });
  view.questions = [q(1, true), q(2, true), q(3, false), q(4, false)];
  view.importSummary = SUMMARY_A;
  return view;
}

function renderDashboard() {
  storage.saveTeacher({ token: 'tok_teacher' });
  return render(
    renderRoutes('/teacher', {
      '/teacher': <TeacherDashboard />,
      '/teacher/login': <LocationProbe label="login" />,
    }),
  );
}

describe('TeacherDashboard', () => {
  it('UT-UI-DASH-01 GET /sessions/current 回 404：顯示 btn-create-session', async () => {
    vi.mocked(api.getCurrentSession).mockRejectedValue(apiError(404, 'SESSION_NOT_FOUND'));
    renderDashboard();
    expect(await screen.findByTestId('btn-create-session')).toBeTruthy();
    expect(screen.queryByTestId('room-code')).toBeNull();
    expect(api.getCurrentSession).toHaveBeenCalledWith('tok_teacher');
    expect(socket.connectTeacher).not.toHaveBeenCalled();
  });

  it('UT-UI-DASH-01 按下建立活動：呼叫 createSession、顯示準備畫面並連 Socket', async () => {
    vi.mocked(api.getCurrentSession).mockRejectedValue(apiError(404, 'SESSION_NOT_FOUND'));
    vi.mocked(api.createSession).mockResolvedValue(makeTeacherView());
    vi.mocked(socket.connectTeacher).mockReturnValue(vi.fn());
    const user = userEvent.setup();
    renderDashboard();
    await user.click(await screen.findByTestId('btn-create-session'));
    expect((await screen.findByTestId('room-code')).textContent).toBe('K7Q2MX');
    expect(api.createSession).toHaveBeenCalledWith('tok_teacher', {});
    expect(socket.connectTeacher).toHaveBeenCalledWith('tok_teacher', 'ses_1', expect.any(Function), expect.any(Function));
    expect(screen.queryByTestId('btn-create-session')).toBeNull();
  });

  it('UT-UI-DASH-02 GET /sessions/current 回 200：不存在 btn-create-session，顯示準備畫面', async () => {
    vi.mocked(api.getCurrentSession).mockResolvedValue(makeTeacherView());
    vi.mocked(socket.connectTeacher).mockReturnValue(vi.fn());
    renderDashboard();
    expect((await screen.findByTestId('room-code')).textContent).toBe('K7Q2MX');
    expect(screen.queryByTestId('btn-create-session')).toBeNull();
    expect(screen.getByTestId('phase-badge').textContent).toBe('準備中');
    expect(screen.getByTestId('team-member-count-1').textContent).toBe('2');
    expect(screen.getByTestId('team-member-count-2').textContent).toBe('1');
    expect(screen.getByTestId('team-member-count-3').textContent).toBe('0');
    expect(screen.getByTestId('team-row-3').textContent).toContain('尚無組員');
    expect(screen.getByText('請先匯入 Guided Notes')).toBeTruthy();
    expect(screen.getByText('第 1 輪 · 公平模式（視窗 3 秒）')).toBeTruthy();
    expect((screen.getByTestId('btn-start') as HTMLButtonElement).disabled).toBe(true);
    expect(socket.connectTeacher).toHaveBeenCalledWith('tok_teacher', 'ses_1', expect.any(Function), expect.any(Function));
  });

  it('UT-UI-DASH-02 收到 teacher:state 時以快照取代畫面（人數即時更新）', async () => {
    vi.mocked(api.getCurrentSession).mockResolvedValue(makeTeacherView());
    vi.mocked(socket.connectTeacher).mockReturnValue(vi.fn());
    renderDashboard();
    await screen.findByTestId('room-code');
    const onState = vi.mocked(socket.connectTeacher).mock.calls[0][2];
    const next = makeTeacherView();
    next.teams[2].members = [{ id: 'mem_9', nickname: 'Amy01', online: true }];
    act(() => onState(next));
    expect(screen.getByTestId('team-member-count-3').textContent).toBe('1');
  });

  it('UT-UI-DASH-02 儲存設定呼叫 updateSettings 並顯示新設定', async () => {
    vi.mocked(api.getCurrentSession).mockResolvedValue(makeTeacherView());
    vi.mocked(api.updateSettings).mockResolvedValue(makeTeacherView({ fairnessMode: 'speed' }));
    vi.mocked(socket.connectTeacher).mockReturnValue(vi.fn());
    const user = userEvent.setup();
    renderDashboard();
    await screen.findByTestId('room-code');
    await user.click(screen.getByTestId('settings-mode-speed'));
    await user.click(screen.getByTestId('settings-save'));
    expect(api.updateSettings).toHaveBeenCalledWith('tok_teacher', 'ses_1', { teamCount: 3, fairnessMode: 'speed' });
    expect(await screen.findByText('第 1 輪 · 純速度')).toBeTruthy();
  });

  it('UT-UI-DASH-02 API 回 401：清除 teacher token 並導向登入頁', async () => {
    vi.mocked(api.getCurrentSession).mockRejectedValue(apiError(401, 'UNAUTHORIZED'));
    renderDashboard();
    expect((await screen.findByTestId('location')).textContent).toBe('login:/teacher/login');
    expect(storage.loadTeacher()).toBeNull();
  });

  it('UT-UI-DASH-02 其他錯誤顯示 error-banner', async () => {
    vi.mocked(api.getCurrentSession).mockRejectedValue(apiError(0, 'NETWORK'));
    renderDashboard();
    expect((await screen.findByTestId('error-banner')).textContent).toBe('發生未預期錯誤，請重新整理');
  });

  it('UT-UI-DASH-03 按 teacher-logout：呼叫 clearTeacher、導向 /teacher/login、api 未被呼叫', async () => {
    vi.mocked(api.getCurrentSession).mockResolvedValue(makeTeacherView());
    const disconnect = vi.fn();
    vi.mocked(socket.connectTeacher).mockReturnValue(disconnect);
    const user = userEvent.setup();
    renderDashboard();
    await screen.findByTestId('room-code');
    const before = API_FNS.map((name) => vi.mocked(api[name]).mock.calls.length);
    await user.click(screen.getByTestId('teacher-logout'));
    expect((await screen.findByTestId('location')).textContent).toBe('login:/teacher/login');
    expect(storage.clearTeacher).toHaveBeenCalled();
    expect(storage.loadTeacher()).toBeNull();
    expect(API_FNS.map((name) => vi.mocked(api[name]).mock.calls.length)).toEqual(before);
    expect(disconnect).toHaveBeenCalled();
  });

  it('UT-UI-DASH-02 補充（002）：SETUP 顯示強調的匯入卡；匯入成功後顯示 READY 畫面與摘要', async () => {
    vi.mocked(api.getCurrentSession).mockResolvedValue(makeTeacherView());
    vi.mocked(api.importSheet).mockResolvedValue({ view: makeReadyView(), summary: SUMMARY_A });
    vi.mocked(socket.connectTeacher).mockReturnValue(vi.fn());
    const user = userEvent.setup();
    const { container } = renderDashboard();
    await screen.findByTestId('room-code');
    expect(container.querySelector('.import-card.is-emphasis')).not.toBeNull();
    expect(screen.queryByTestId('import-summary')).toBeNull();

    await user.type(screen.getByTestId('import-input'), 'fixture-template-a');
    await user.click(screen.getByTestId('import-submit'));

    expect((await screen.findByTestId('import-question-count')).textContent).toBe('4');
    expect(api.importSheet).toHaveBeenCalledTimes(1);
    expect(api.importSheet).toHaveBeenCalledWith('tok_teacher', 'ses_1', 'fixture-template-a');
    expect(screen.getByText('已匯入 4 題，等待學生加入')).toBeTruthy();
    expect(screen.getByTestId('phase-badge').textContent).toBe('等待開始');
    expect(container.querySelector('.import-card.is-emphasis')).toBeNull();
  });

  it('UT-UI-DASH-02 補充（002）：READY 重新整理後仍顯示摘要、題號清單，匯入框預填 spreadsheetId', async () => {
    vi.mocked(api.getCurrentSession).mockResolvedValue(makeReadyView());
    vi.mocked(socket.connectTeacher).mockReturnValue(vi.fn());
    renderDashboard();
    expect((await screen.findByTestId('import-summary')).textContent).toContain(
      '偵測到 4 題，其中 2 題組（共 4 子題）、2 單題',
    );
    expect(screen.getByTestId('import-group-count').textContent).toBe('2');
    expect(screen.getByText('已匯入 4 題，等待學生加入')).toBeTruthy();
    expect(screen.queryByText('請先匯入 Guided Notes')).toBeNull();
    expect((screen.getByTestId('import-input') as HTMLInputElement).value).toBe('fixture-template-a');
    expect(screen.getAllByText('單題')).toHaveLength(2);
    expect(screen.getAllByText('題組 · （1）（2）')).toHaveLength(2);
  });

  it('UT-UI-DASH-02 補充（002）：匯入失敗只在匯入卡內顯示一個 error-banner', async () => {
    vi.mocked(api.getCurrentSession).mockResolvedValue(makeTeacherView());
    vi.mocked(api.importSheet).mockRejectedValue(apiError(422, 'HEADER_NOT_FOUND'));
    vi.mocked(socket.connectTeacher).mockReturnValue(vi.fn());
    const user = userEvent.setup();
    renderDashboard();
    await screen.findByTestId('room-code');
    await user.type(screen.getByTestId('import-input'), 'fixture-template-a');
    await user.click(screen.getByTestId('import-submit'));
    expect(await screen.findByText('學習單需要的格式')).toBeTruthy();
    expect(screen.getAllByTestId('error-banner')).toHaveLength(1);
    expect(screen.getByTestId('phase-badge').textContent).toBe('準備中');
  });

  it('UT-UI-DASH-03 沒有 teacher token：導向 /teacher/login', async () => {
    render(
      renderRoutes('/teacher', {
        '/teacher': <TeacherDashboard />,
        '/teacher/login': <LocationProbe label="login" />,
      }),
    );
    expect((await screen.findByTestId('location')).textContent).toBe('login:/teacher/login');
    expect(api.getCurrentSession).not.toHaveBeenCalled();
  });
});
