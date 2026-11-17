import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PublicSessionInfo } from '@quiz/shared';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../../src/api';
import { JoinForm } from '../../src/components/JoinForm';
import { loadMember } from '../../src/storage';
import { apiError, LocationProbe, renderRoutes } from '../helpers';

vi.mock('../../src/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api')>();
  return { ...actual, getPublicInfo: vi.fn(), joinSession: vi.fn() };
});

const INFO: PublicSessionInfo = {
  roomCode: 'K7Q2MX',
  phase: 'SETUP',
  teams: [
    { id: 'team_1', name: '第 1 組', memberCount: 2 },
    { id: 'team_2', name: '第 2 組', memberCount: 1 },
    { id: 'team_3', name: '第 3 組', memberCount: 0 },
  ],
};

const submitBtn = () => screen.getByTestId('join-submit') as HTMLButtonElement;

function renderJoin(initialRoom?: string) {
  return render(
    renderRoutes('/join', {
      '/join': <JoinForm initialRoom={initialRoom} />,
      '/play': <LocationProbe label="play" />,
    }),
  );
}

async function lookupRoom(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByTestId('join-room'), 'k7q2mx');
  await user.click(screen.getByTestId('join-room-next'));
  await screen.findByTestId('join-team-1');
}

describe('JoinForm', () => {
  it('UT-UI-JOIN-01 輸入房間碼 → 下一步：呼叫 getPublicInfo，顯示各組與人數', async () => {
    vi.mocked(api.getPublicInfo).mockResolvedValue(INFO);
    const user = userEvent.setup();
    renderJoin();
    await lookupRoom(user);
    expect(api.getPublicInfo).toHaveBeenCalledWith('K7Q2MX');
    expect(screen.getByTestId('join-team-1').textContent).toBe('第 1 組目前 2 人');
    expect(screen.getByTestId('join-team-2').textContent).toBe('第 2 組目前 1 人');
    expect(screen.getByTestId('join-team-3').textContent).toBe('第 3 組目前 0 人');
  });

  it('UT-UI-JOIN-01 房間碼錯誤：在房間碼欄位下方顯示錯誤', async () => {
    vi.mocked(api.getPublicInfo).mockRejectedValue(apiError(404, 'SESSION_NOT_FOUND'));
    const user = userEvent.setup();
    renderJoin();
    await user.type(screen.getByTestId('join-room'), 'K7Q2MA');
    await user.click(screen.getByTestId('join-room-next'));
    expect((await screen.findByTestId('error-banner')).textContent).toBe('找不到此活動，請確認房間碼');
    expect(screen.getByTestId('join-room').className).toContain('has-error');
    expect(screen.queryByTestId('join-team-1')).toBeNull();
  });

  it('UT-UI-JOIN-02 未選組或暱稱空白：join-submit disabled', async () => {
    vi.mocked(api.getPublicInfo).mockResolvedValue(INFO);
    const user = userEvent.setup();
    renderJoin();
    expect(submitBtn().disabled).toBe(true);
    await lookupRoom(user);
    await user.type(screen.getByTestId('join-nickname'), 'Amy');
    expect(submitBtn().disabled).toBe(true); // 未選組
    await user.click(screen.getByTestId('join-team-2'));
    expect(submitBtn().disabled).toBe(false);
    await user.clear(screen.getByTestId('join-nickname'));
    await user.type(screen.getByTestId('join-nickname'), '   ');
    expect(submitBtn().disabled).toBe(true); // 暱稱空白
  });

  it('UT-UI-JOIN-03 api 回 NICKNAME_TAKEN：顯示錯誤、不導頁', async () => {
    vi.mocked(api.getPublicInfo).mockResolvedValue(INFO);
    vi.mocked(api.joinSession).mockRejectedValue(apiError(409, 'NICKNAME_TAKEN'));
    const user = userEvent.setup();
    renderJoin();
    await lookupRoom(user);
    await user.click(screen.getByTestId('join-team-1'));
    await user.type(screen.getByTestId('join-nickname'), '小明');
    await user.click(submitBtn());
    expect((await screen.findByTestId('error-banner')).textContent).toBe('這個暱稱在組內已被使用');
    expect(screen.getByTestId('join-nickname').className).toContain('has-error');
    expect(screen.queryByTestId('location')).toBeNull();
    expect(loadMember()).toBeNull();
  });

  it('UT-UI-JOIN-04 成功：saveMember 後導向 /play', async () => {
    vi.mocked(api.getPublicInfo).mockResolvedValue(INFO);
    vi.mocked(api.joinSession).mockResolvedValue({ token: 'tok_m', memberId: 'mem_1', teamId: 'team_1', sessionId: 'ses_1' });
    const user = userEvent.setup();
    renderJoin('k7q2mx');
    expect((screen.getByTestId('join-room') as HTMLInputElement).value).toBe('K7Q2MX');
    await user.click(screen.getByTestId('join-room-next'));
    await user.click(await screen.findByTestId('join-team-1'));
    await user.type(screen.getByTestId('join-nickname'), '小明');
    await user.click(submitBtn());
    expect((await screen.findByTestId('location')).textContent).toBe('play:/play');
    expect(api.joinSession).toHaveBeenCalledWith('K7Q2MX', { teamId: 'team_1', nickname: '小明' });
    expect(loadMember()).toEqual({ token: 'tok_m', roomCode: 'K7Q2MX', memberId: 'mem_1' });
  });
});
