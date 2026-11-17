import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import * as api from '../api';
import { toErrorView, type AppErrorView } from '../messages';
import { saveTeacher } from '../storage';
import { ErrorBanner } from './ErrorBanner';

// TECH_SPEC §10.4、UI_SPEC §4.2（設計稿 T1；錯誤 E4 D）：成功 saveTeacher → /teacher，失敗顯示 error-banner
export function LoginForm() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<AppErrorView | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { token } = await api.login(password);
      saveTeacher({ token });
      navigate('/teacher');
    } catch (err) {
      setError(toErrorView(err));
      setBusy(false);
    }
  }

  return (
    <form className="card login-card" onSubmit={onSubmit} noValidate>
      {error && <ErrorBanner message={error.message} />}
      <h1 className="page-title">老師登入</h1>
      <p className="desc">輸入管理密碼後，即可建立活動、匯入學習單並主持搶答。</p>
      <label className="field">
        <span className="field-label">管理密碼</span>
        <input
          data-testid="teacher-password"
          className="input"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <button data-testid="teacher-login-submit" className="btn btn-primary btn-block" type="submit" disabled={busy}>
        登入
      </button>
    </form>
  );
}
