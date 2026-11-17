import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { TeamView } from '@quiz/shared';
import * as api from '../api';
import { toErrorView, type AppErrorView } from '../messages';
import { connectMember } from '../socket';
import { clearMember, loadMember } from '../storage';

// TECH_SPEC §10.3（001 範圍：view、me、error）；§12.2：401 → clearMember 並導向 /join?room=原房間碼
export function usePlay(): {
  view: TeamView | null;
  me: { id: string; nickname: string } | null;
  error: AppErrorView | null;
} {
  const navigate = useNavigate();
  const [view, setView] = useState<TeamView | null>(null);
  const [me, setMe] = useState<{ id: string; nickname: string } | null>(null);
  const [error, setError] = useState<AppErrorView | null>(null);
  const disconnectRef = useRef<(() => void) | null>(null);

  const stored = loadMember();
  const token = stored?.token ?? null;
  const roomCode = stored?.roomCode ?? '';

  const unauthorized = useCallback(() => {
    disconnectRef.current?.();
    disconnectRef.current = null;
    clearMember();
    navigate(roomCode ? `/join?room=${encodeURIComponent(roomCode)}` : '/join', { replace: true });
  }, [navigate, roomCode]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api
      .getPlayState(token)
      .then((state) => {
        if (cancelled) return;
        const { me: who, ...teamView } = state;
        setMe(who);
        setView(teamView);
        disconnectRef.current = connectMember(
          token,
          (next) => {
            if (!cancelled) setView(next); // me 保留 REST 取得的值
          },
          unauthorized,
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof api.ApiError && err.status === 401) {
          unauthorized();
          return;
        }
        setError(toErrorView(err));
      });
    return () => {
      cancelled = true;
      disconnectRef.current?.();
      disconnectRef.current = null;
    };
    // 只在掛載時查詢一次
  }, []);

  return { view, me, error };
}
