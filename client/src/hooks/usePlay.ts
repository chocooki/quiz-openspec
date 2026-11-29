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
  setDraft(questionId: string, answers: string[]): void;
  submit(questionId: string): Promise<void>;
  withdraw(submissionId: string): Promise<void>;
} {
  const navigate = useNavigate();
  const [view, setView] = useState<TeamView | null>(null);
  const [me, setMe] = useState<{ id: string; nickname: string } | null>(null);
  const [error, setError] = useState<AppErrorView | null>(null);
  const disconnectRef = useRef<(() => void) | null>(null);
  const draftTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const draftEditedAt = useRef(new Map<string, number>());
  const [actionBusy, setActionBusy] = useState(false);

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
            if (cancelled) return;
            setView((current) => {
              const drafts = { ...next.drafts };
              for (const [questionId, editedAt] of draftEditedAt.current) {
                const localDraft = current?.drafts[questionId];
                if (Date.now() - editedAt < 1000 && localDraft !== undefined) drafts[questionId] = localDraft;
              }
              return { ...next, drafts };
            }); // me 保留 REST 取得的值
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
      for (const timer of draftTimers.current.values()) clearTimeout(timer);
      draftTimers.current.clear();
    };
    // 只在掛載時查詢一次
  }, []);

  const setDraft = useCallback((questionId: string, answers: string[]) => {
    draftEditedAt.current.set(questionId, Date.now());
    setView((current) => current ? {
      ...current,
      drafts: { ...current.drafts, [questionId]: { answers, updatedBy: me?.nickname ?? '', updatedAt: Date.now() } },
    } : current);
    const oldTimer = draftTimers.current.get(questionId);
    if (oldTimer) clearTimeout(oldTimer);
    const timer = setTimeout(() => {
      if (token) void api.updateDraft(token, questionId, answers).catch((err) => setError(toErrorView(err)));
      draftTimers.current.delete(questionId);
    }, 300);
    draftTimers.current.set(questionId, timer);
  }, [me?.nickname, token]);

  const submit = useCallback(async (questionId: string) => {
    if (!token || !view || actionBusy) return;
    const draft = view.drafts[questionId];
    if (!draft) return;
    setActionBusy(true);
    setError(null);
    try {
      await api.submitAnswers(token, questionId, draft.answers);
    } catch (err) {
      setError(toErrorView(err));
    } finally {
      setActionBusy(false);
    }
  }, [actionBusy, token, view]);

  const withdraw = useCallback(async (submissionId: string) => {
    if (!token || actionBusy) return;
    setActionBusy(true);
    setError(null);
    try {
      await api.withdrawSubmission(token, submissionId);
    } catch (err) {
      setError(toErrorView(err));
    } finally {
      setActionBusy(false);
    }
  }, [actionBusy, token]);

  return { view, me, error, setDraft, submit, withdraw };
}
