import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import type { ImportSummary as ImportSummaryData, TeacherView } from '@quiz/shared';
import type { SettingsInput } from '../api';
import { Brand } from '../components/Brand';
import { ErrorBanner } from '../components/ErrorBanner';
import { LogoutIcon, PlusIcon } from '../components/icons';
import { ImportForm } from '../components/ImportForm';
import { ImportSummary } from '../components/ImportSummary';
import { PhaseBadge } from '../components/PhaseBadge';
import { RoomCode } from '../components/RoomCode';
import { SettingsForm } from '../components/SettingsForm';
import { TeamList } from '../components/TeamList';
import { useTeacher } from '../hooks/useTeacher';
import { clearTeacher, loadTeacher } from '../storage';

// TECH_SPEC §10.4、§12.1；UI_SPEC §4.1、§4.2、§4.3、§7（設計稿 E2 空狀態、E3 準備中、T2 等待開始）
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
        ) : session.phase === 'READY' ? (
          <p className="controlbar-title">已匯入 {view.questions.length} 題，等待學生加入</p>
        ) : null}
      </div>
    </section>
  );
}

/** UI_SPEC §4.3：匯入卡（SETUP 時強調邊框）；有摘要時顯示 ImportSummary（重新整理後仍顯示） */
function ImportCard({
  view,
  busy,
  onImport,
}: {
  view: TeacherView;
  busy: boolean;
  onImport: (spreadsheet: string) => Promise<ImportSummaryData>;
}) {
  const emphasis = view.session.phase === 'SETUP';
  return (
    <section className={`card import-card${emphasis ? ' is-emphasis' : ''}`} aria-labelledby="import-title">
      <h2 id="import-title">匯入 Guided Notes</h2>
      <ImportForm busy={busy} onImport={onImport} initialValue={view.session.spreadsheetId} />
      {view.importSummary && <ImportSummary summary={view.importSummary} questions={view.questions} />}
    </section>
  );
}

function TeacherDashboardContent() {
  const navigate = useNavigate();
  const { view, error, busy, loading, createSession, updateSettings, importSheet } = useTeacher();
  // 匯入失敗的錯誤由匯入卡內的 error-banner 顯示，頁面上方不重複顯示
  const [importFailed, setImportFailed] = useState(false);

  async function handleImport(spreadsheet: string): Promise<ImportSummaryData> {
    setImportFailed(false);
    try {
      return await importSheet(spreadsheet);
    } catch (err) {
      setImportFailed(true);
      throw err;
    }
  }

  async function handleSaveSettings(input: SettingsInput): Promise<void> {
    setImportFailed(false);
    await updateSettings(input);
  }

  const showImport = view !== null && (view.session.phase === 'SETUP' || view.session.phase === 'READY');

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
          {error && !importFailed && <ErrorBanner message={error.message} />}
          <ControlText view={view} />
          <div className="two-col">
            <div className="col-left">
              {showImport && <ImportCard view={view} busy={busy} onImport={handleImport} />}
              <SettingsForm session={view.session} busy={busy} onSave={handleSaveSettings} />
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
