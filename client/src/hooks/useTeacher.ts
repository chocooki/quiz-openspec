import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ImportSummary, TeacherView } from '@quiz/shared';
import * as api from '../api';
import { toErrorView, type AppErrorView } from '../messages';
import { connectTeacher } from '../socket';
import { clearTeacher, loadTeacher } from '../storage';

// TECH_SPEC §10.3（001 範圍：view、error、busy、createSession、updateSettings；002：importSheet）。
// loading 為內部輔助：區分「尚在查詢」與「沒有活動（view = null）」，避免建立按鈕閃現。
export function useTeacher(): {
  view: TeacherView | null;
  error: AppErrorView | null;
  busy: boolean;
  loading: boolean;
  createSession(input: api.SettingsInput): Promise<void>;
  updateSettings(input: api.SettingsInput): Promise<void>;
  importSheet(spreadsheet: string): Promise<ImportSummary>;
  start(): Promise<void>;
  end(): Promise<void>;
  reset(): Promise<void>;
  rejectWinner(questionId: string): Promise<void>;
  exportToSheet(): Promise<number>;
  restoreSheet(): Promise<number>;
  downloadCsv(): Promise<void>;
} {
  const navigate = useNavigate();
  const [view, setView] = useState<TeacherView | null>(null);
  const [error, setError] = useState<AppErrorView | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const disconnectRef = useRef<(() => void) | null>(null);
  const mountedRef = useRef(true);

  const token = loadTeacher()?.token ?? null;

  const unauthorized = useCallback(() => {
    disconnectRef.current?.();
    disconnectRef.current = null;
    clearTeacher();
    navigate('/teacher/login', { replace: true });
  }, [navigate]);

  const connect = useCallback(
    (sessionId: string) => {
      if (!token || disconnectRef.current) return;
      disconnectRef.current = connectTeacher(
        token,
        sessionId,
        (next) => {
          if (mountedRef.current) setView(next);
        },
        unauthorized,
      );
    },
    [token, unauthorized],
  );

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof api.ApiError && err.status === 401) {
        unauthorized();
        return;
      }
      setError(toErrorView(err));
    },
    [unauthorized],
  );

  useEffect(() => {
    mountedRef.current = true;
    if (!token) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    api
      .getCurrentSession(token)
      .then((v) => {
        if (cancelled) return;
        setView(v);
        setLoading(false);
        connect(v.session.id);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof api.ApiError && err.code === 'SESSION_NOT_FOUND') {
          setView(null);
        } else {
          handleError(err);
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
      mountedRef.current = false;
      disconnectRef.current?.();
      disconnectRef.current = null;
    };
    // 只在掛載時查詢一次
  }, []);

  const createSession = useCallback(
    async (input: api.SettingsInput) => {
      if (!token || busy) return;
      setBusy(true);
      setError(null);
      try {
        const v = await api.createSession(token, input);
        setView(v);
        connect(v.session.id);
      } catch (err) {
        handleError(err);
      } finally {
        if (mountedRef.current) setBusy(false);
      }
    },
    [token, busy, connect, handleError],
  );

  const updateSettings = useCallback(
    async (input: api.SettingsInput) => {
      if (!token || !view || busy) return;
      setBusy(true);
      setError(null);
      try {
        setView(await api.updateSettings(token, view.session.id, input));
      } catch (err) {
        handleError(err);
      } finally {
        if (mountedRef.current) setBusy(false);
      }
    },
    [token, view, busy, handleError],
  );

  /** 匯入（design D9）：busy 時不呼叫 API 直接 reject；成功 setView 並回傳摘要；失敗設定 error 並 reject */
  const importSheet = useCallback(
    async (spreadsheet: string): Promise<ImportSummary> => {
      if (!token || !view) throw new api.ApiError(0, 'SESSION_NOT_FOUND', 'SESSION_NOT_FOUND');
      if (busy) throw new api.ApiError(0, 'BUSY', 'BUSY');
      setBusy(true);
      setError(null);
      try {
        const { view: next, summary } = await api.importSheet(token, view.session.id, spreadsheet);
        if (mountedRef.current) setView(next);
        return summary;
      } catch (err) {
        handleError(err);
        throw err;
      } finally {
        if (mountedRef.current) setBusy(false);
      }
    },
    [token, view, busy, handleError],
  );

  const phaseAction = useCallback(async (action: (token: string, sessionId: string) => Promise<TeacherView>) => {
    if (!token || !view || busy) return;
    setBusy(true);
    setError(null);
    try {
      setView(await action(token, view.session.id));
    } catch (err) {
      handleError(err);
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }, [token, view, busy, handleError]);

  const start = useCallback(() => phaseAction(api.startSession), [phaseAction]);
  const end = useCallback(() => phaseAction(api.endSession), [phaseAction]);
  const reset = useCallback(() => phaseAction(api.resetSession), [phaseAction]);
  const rejectWinner = useCallback(async (questionId: string) => {
    if (!token || !view || busy) return;
    setBusy(true);
    setError(null);
    try {
      setView(await api.rejectWinner(token, view.session.id, questionId));
    } catch (err) {
      handleError(err);
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }, [token, view, busy, handleError]);

  const exportToSheet = useCallback(async () => {
    if (!token || !view || busy) return 0;
    setBusy(true);
    setError(null);
    try {
      return (await api.exportToSheet(token, view.session.id)).updatedCells;
    } catch (err) {
      handleError(err);
      return 0;
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }, [token, view, busy, handleError]);

  const restoreSheet = useCallback(async () => {
    if (!token || !view || busy) return 0;
    setBusy(true);
    setError(null);
    try {
      return (await api.restoreSheet(token, view.session.id)).updatedCells;
    } catch (err) {
      handleError(err);
      return 0;
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }, [token, view, busy, handleError]);

  const downloadCsv = useCallback(async () => {
    if (!token || !view || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.downloadCsv(token, view.session.id);
    } catch (err) {
      handleError(err);
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }, [token, view, busy, handleError]);

  return { view, error, busy, loading, createSession, updateSettings, importSheet, start, end, reset, rejectWinner, exportToSheet, restoreSheet, downloadCsv };
}
