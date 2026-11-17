import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../../src/api';
import { Join } from '../../src/pages/Join';
import * as storage from '../../src/storage';
import { apiError, LocationProbe, makeTeamView, renderRoutes } from '../helpers';

vi.mock('../../src/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api')>();
  return { ...actual, getPlayState: vi.fn(), getPublicInfo: vi.fn(), joinSession: vi.fn() };
});
vi.mock('../../src/storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/storage')>();
  return { ...actual, clearMember: vi.fn(actual.clearMember) };
});

function renderJoinPage(path = '/join') {
  return render(
    renderRoutes(path, {
      '/join': <Join />,
      '/play': <LocationProbe label="play" />,
    }),
  );
}

describe('Join 頁', () => {
  it('UT-UI-JOIN-05 有 member token 且 GET /state 回 200：導向 /play，不顯示 JoinForm', async () => {
    storage.saveMember({ token: 'tok_m', roomCode: 'K7Q2MX', memberId: 'mem_1' });
    vi.mocked(api.getPlayState).mockResolvedValue({ ...makeTeamView(), me: { id: 'mem_1', nickname: '小明' } });
    renderJoinPage();
    expect((await screen.findByTestId('location')).textContent).toBe('play:/play');
    expect(api.getPlayState).toHaveBeenCalledWith('tok_m');
    expect(screen.queryByTestId('join-room')).toBeNull();
    expect(storage.loadMember()).not.toBeNull();
  });

  it('UT-UI-JOIN-06 有 member token 且 GET /state 回 401：clearMember，join-room 預填原 roomCode', async () => {
    storage.saveMember({ token: 'tok_old', roomCode: 'K7Q2MX', memberId: 'mem_1' });
    vi.mocked(api.getPlayState).mockRejectedValue(apiError(401, 'UNAUTHORIZED'));
    renderJoinPage('/join?room=ZZZZZZ');
    const input = (await screen.findByTestId('join-room')) as HTMLInputElement;
    expect(input.value).toBe('K7Q2MX');
    expect(storage.clearMember).toHaveBeenCalled();
    expect(storage.loadMember()).toBeNull();
    expect(screen.queryByTestId('location')).toBeNull();
  });

  it('UT-UI-JOIN-06 沒有 token：?room= 預填且不自動查詢', async () => {
    renderJoinPage('/join?room=k7q2mx');
    expect(((await screen.findByTestId('join-room')) as HTMLInputElement).value).toBe('K7Q2MX');
    expect(api.getPlayState).not.toHaveBeenCalled();
    expect(api.getPublicInfo).not.toHaveBeenCalled();
  });

  it('UT-UI-JOIN-06 查詢失敗（非 401）：顯示錯誤並保留 token', async () => {
    storage.saveMember({ token: 'tok_m', roomCode: 'K7Q2MX', memberId: 'mem_1' });
    vi.mocked(api.getPlayState).mockRejectedValue(apiError(0, 'NETWORK'));
    renderJoinPage();
    expect((await screen.findByTestId('error-banner')).textContent).toBe('發生未預期錯誤，請重新整理');
    expect((screen.getByTestId('join-room') as HTMLInputElement).value).toBe('K7Q2MX');
    expect(storage.loadMember()).not.toBeNull();
  });
});
