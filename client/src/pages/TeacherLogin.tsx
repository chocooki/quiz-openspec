import { Link } from 'react-router-dom';
import { Brand } from '../components/Brand';
import { LoginForm } from '../components/LoginForm';

// UI_SPEC §4.2（設計稿 T1）：頂部列只有標誌與「回首頁」
export function TeacherLogin() {
  return (
    <div className="center-page">
      <header className="topbar">
        <div className="topbar-inner">
          <Brand role="老師端" />
          <div className="topbar-right">
            <Link to="/" className="topbar-link">回首頁</Link>
          </div>
        </div>
      </header>
      <main className="center-main">
        <LoginForm />
      </main>
    </div>
  );
}
