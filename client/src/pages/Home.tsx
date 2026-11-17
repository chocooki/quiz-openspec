import { Link } from 'react-router-dom';
import { MonitorIcon, UsersIcon } from '../components/icons';

// UI_SPEC §4.2、§7（設計稿 E1）
export function Home() {
  return (
    <div className="center-page">
      <main className="center-main">
        <div className="home">
          <span className="logo logo-lg" aria-hidden="true">答</span>
          <h1>課堂搶答</h1>
          <p className="home-sub">Guided Notes 線上搶答</p>
          <div className="home-cards">
            <Link to="/teacher/login" className="home-card primary">
              <MonitorIcon />
              <h2>我是老師</h2>
              <p>建立活動、匯入學習單、主持搶答</p>
            </Link>
            <Link to="/join" className="home-card">
              <UsersIcon />
              <h2>我是學生</h2>
              <p>輸入房間碼，和組員一起作答</p>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
