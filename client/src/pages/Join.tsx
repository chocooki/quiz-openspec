import { useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import * as api from '../api';
import { ErrorBanner } from '../components/ErrorBanner';
import { JoinForm } from '../components/JoinForm';
import { toErrorView, type AppErrorView } from '../messages';
import { clearMember, loadMember } from '../storage';

type Check =
  | { status: 'checking' }
  | { status: 'joined' }
  | { status: 'form'; room: string; error?: AppErrorView };

// TECH_SPEC §10.1、§12.2：已有 member token 時先查 GET /api/play/state；
// 200 → /play（不允許重複加入）；401 → clearMember 並以原房間碼預填；?room= 只預填
export function Join() {
  const [params] = useSearchParams();
  const queryRoom = params.get('room') ?? '';
  const [check, setCheck] = useState<Check>(() =>
    loadMember() ? { status: 'checking' } : { status: 'form', room: queryRoom },
  );

  useEffect(() => {
    const stored = loadMember();
    if (!stored) return;
    let cancelled = false;
    api
      .getPlayState(stored.token)
      .then(() => {
        if (!cancelled) setCheck({ status: 'joined' });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof api.ApiError && err.status === 401) {
          clearMember();
          setCheck({ status: 'form', room: stored.roomCode });
        } else {
          setCheck({ status: 'form', room: stored.roomCode, error: toErrorView(err) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (check.status === 'joined') return <Navigate to="/play" replace />;

  return (
    <div className="student-page">
      <div className="join-page" style={{ paddingBottom: 0 }}>
        <span className="join-brand">
          <span className="logo" aria-hidden="true">答</span>
          課堂搶答
        </span>
      </div>
      {check.status === 'checking' ? (
        <p className="loading">確認身分中…</p>
      ) : (
        <>
          {check.error && (
            <div style={{ padding: '0 20px' }}>
              <ErrorBanner message={check.error.message} />
            </div>
          )}
          <JoinForm initialRoom={check.room} />
        </>
      )}
    </div>
  );
}
