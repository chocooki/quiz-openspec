import { Navigate, useNavigate } from 'react-router-dom';
import type { TeacherView } from '@quiz/shared';
import { Brand } from '../components/Brand';
import { ErrorBanner } from '../components/ErrorBanner';
import { LogoutIcon, PlusIcon } from '../components/icons';
import { PhaseBadge } from '../components/PhaseBadge';
import { RoomCode } from '../components/RoomCode';
import { SettingsForm } from '../components/SettingsForm';
import { TeamList } from '../components/TeamList';
import { useTeacher } from '../hooks/useTeacher';
import { clearTeacher, loadTeacher } from '../storage';

// TECH_SPEC §10.4、§12.1；UI_SPEC §4.1、§4.2、§7（設計稿 E2 空狀態、E3 準備中版面，不含匯入卡）
// 控制列在 001 只有文字（design Open Question 3）：ControlBar 三顆按鈕屬於 003。

function modeText(session: TeacherView['session']): string {
  return session.fairnessMode === 'fair' ? `公平模式（視窗 ${session.windowSec} 秒）` : '純速度';
}

function ControlText({ view }: { view: TeacherView }) {
  const { session } = view;
  return (
    <section className="card controlbar" aria-label="控制列">
      <div>
        <p className="controlbar-meta">第 {session.round} 輪 · {modeText(session)}</p>
        {session.phase === 'SETUP' ? (
          <>
            <p className="controlbar-title">請先匯入 Guided Notes</p>
            <p className="controlbar-desc">匯入成功後才能開始搶答；學生現在就可以先加入。</p>
          </>
        ) : null}
      </div>
    </section>
  );
}

function TeacherDashboardContent() {
  const navigate = useNavigate();
  const { view, error, busy, loading, createSession, updateSettings } = useTeacher();

  function logout() {
    // 不呼叫伺服器：清除本分頁 token，離開頁面時 useTeacher 會中斷 Socket
    clearTeacher();
    navigate('/teacher/login', { replace: true });
  }

  return (
    <div className="teacher-page">
      <header className="topbar">
        <div className="topbar-inner">
          <Brand role="老師端" />
          {view && <PhaseBadge phase={view.session.phase} />}
          <div className="topbar-right">
            {view && (
              <span className="room-pill">
                房間碼 <strong>{view.session.roomCode}</strong>
              </span>
            )}
            <button data-testid="teacher-logout" type="button" className="btn btn-secondary btn-sm" onClick={logout}>
              <LogoutIcon />
              登出
            </button>
          </div>
        </div>
      </header>

      {loading ? (
        <p className="loading">載入中…</p>
      ) : view === null ? (
        <main className="center-main">
          <section className="card empty-card">
            {error && <ErrorBanner message={error.message} />}
            <span className="icon-circle"><PlusIcon /></span>
            <h2>還沒有活動</h2>
            <p>
              建立活動後會產生 6 碼房間碼，預設 6 組、公平模式（視窗 3 秒），之後都可以修改。系統同一時間只會有一個活動，下一堂課可用「重新開始一輪」沿用。
            </p>
            <button
              data-testid="btn-create-session"
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void createSession({})}
            >
              建立活動
            </button>
          </section>
        </main>
      ) : (
        <main className="teacher-main">
          {error && <ErrorBanner message={error.message} />}
          <ControlText view={view} />
          <div className="two-col">
            <div className="col-left">
              <SettingsForm session={view.session} busy={busy} onSave={updateSettings} />
            </div>
            <div className="col-right">
              <RoomCode roomCode={view.session.roomCode} />
              <TeamList teams={view.teams} />
            </div>
          </div>
        </main>
      )}
    </div>
  );
}

export function TeacherDashboard() {
  // 進入條件（TECH_SPEC §10.1）：sessionStorage 沒有 teacher token → /teacher/login
  if (!loadTeacher()) return <Navigate to="/teacher/login" replace />;
  return <TeacherDashboardContent />;
}
