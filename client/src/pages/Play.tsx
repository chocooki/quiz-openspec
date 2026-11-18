import { Navigate } from 'react-router-dom';
import { ErrorBanner } from '../components/ErrorBanner';
import { ClockIcon, DocumentIcon } from '../components/icons';
import { TeamHeader } from '../components/TeamHeader';
import { usePlay } from '../hooks/usePlay';
import { loadMember } from '../storage';

// UI_SPEC §5.1、§5.2（設計稿 E5 C、S2 上方提示卡）。有題目時顯示「等待老師開始／共 n 題」，否則「老師尚未匯入題目」。
function PlayContent() {
  const { view, me, error } = usePlay();

  if (!view || !me) {
    return (
      <div className="student-page">
        <main className="student-main">
          {error ? <ErrorBanner message={error.message} /> : <p className="loading">載入中…</p>}
        </main>
      </div>
    );
  }

  return (
    <div className="student-page">
      <TeamHeader view={view} me={me} />
      <main className="student-main">
        {error && <ErrorBanner message={error.message} />}
        {view.questions.length > 0 ? (
          // S2 上方深色提示卡；下方停用的作答卡屬於 003 的 AnswerCard（design Open Question 8）
          <section className="wait-start-card">
            <ClockIcon />
            <div>
              <h2>等待老師開始</h2>
              <p>共 {view.questions.length} 題，開始後才能作答</p>
            </div>
          </section>
        ) : (
          <section className="card waiting-card">
            <DocumentIcon />
            <h2>老師尚未匯入題目</h2>
            <p>題目匯入後會自動出現，不用重新整理</p>
          </section>
        )}
      </main>
    </div>
  );
}

export function Play() {
  // 進入條件（TECH_SPEC §10.1）：localStorage 沒有 member token → /join
  if (!loadMember()) return <Navigate to="/join" replace />;
  return <PlayContent />;
}
