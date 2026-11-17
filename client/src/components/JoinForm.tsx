import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { PublicSessionInfo } from '@quiz/shared';
import * as api from '../api';
import { toErrorView, type AppErrorView } from '../messages';
import { saveMember } from '../storage';
import { ErrorBanner } from './ErrorBanner';

type Field = 'room' | 'team' | 'nickname' | 'general';

// 依錯誤碼決定錯誤顯示在哪個欄位下方（UI_SPEC §5.5）
function fieldOf(code: string): Field {
  if (code === 'SESSION_NOT_FOUND') return 'room';
  if (code === 'TEAM_NOT_FOUND') return 'team';
  if (code === 'NICKNAME_TAKEN' || code === 'INVALID_NICKNAME') return 'nickname';
  return 'general';
}

// TECH_SPEC §10.4、UI_SPEC §5.2（設計稿 S1、E5 A／B）。暱稱格式交給伺服器判斷。
export function JoinForm({ initialRoom = '' }: { initialRoom?: string }) {
  const navigate = useNavigate();
  const [room, setRoom] = useState(initialRoom.toUpperCase());
  const [info, setInfo] = useState<PublicSessionInfo | null>(null);
  const [teamId, setTeamId] = useState<string | null>(null);
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState<(AppErrorView & { field: Field }) | null>(null);
  const [busy, setBusy] = useState(false);

  async function lookup() {
    if (busy || room.trim() === '') return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.getPublicInfo(room.trim());
      setInfo(result);
      if (teamId && !result.teams.some((t) => t.id === teamId)) setTeamId(null);
    } catch (err) {
      const v = toErrorView(err);
      setInfo(null);
      setTeamId(null);
      setError({ ...v, field: v.code === 'SESSION_NOT_FOUND' ? 'room' : 'general' });
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!info || !teamId || nickname.trim() === '' || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.joinSession(info.roomCode, { teamId, nickname });
      saveMember({ token: r.token, roomCode: info.roomCode, memberId: r.memberId });
      navigate('/play');
    } catch (err) {
      const v = toErrorView(err);
      setError({ ...v, field: fieldOf(v.code) });
      setBusy(false);
    }
  }

  const errorFor = (field: Field) =>
    error && error.field === field ? <ErrorBanner message={error.message} inline={field !== 'general'} /> : null;
  const canSubmit = info !== null && teamId !== null && nickname.trim() !== '' && !busy;

  return (
    <form className="join-page" onSubmit={onSubmit} noValidate>
      <h1 className="page-title">加入搶答</h1>
      {errorFor('general')}

      <div className="field">
        <label className="field-label" htmlFor="join-room">房間碼</label>
        <div className="join-room-row">
          <input
            id="join-room"
            data-testid="join-room"
            className={`input join-room-input${error?.field === 'room' ? ' has-error' : ''}`}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={room}
            onChange={(e) => {
              setRoom(e.target.value.toUpperCase());
              setInfo(null);
              setTeamId(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void lookup();
              }
            }}
          />
          <button
            data-testid="join-room-next"
            type="button"
            className="btn btn-secondary"
            disabled={busy || room.trim() === ''}
            onClick={() => void lookup()}
          >
            下一步
          </button>
        </div>
        {errorFor('room')}
      </div>

      {info && (
        <div className="field">
          <span className="field-label">選擇組別</span>
          <div className="team-grid" role="radiogroup" aria-label="選擇組別">
            {info.teams.map((t, i) => {
              const selected = t.id === teamId;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-testid={`join-team-${i + 1}`}
                  className={selected ? 'team-option selected' : 'team-option'}
                  onClick={() => setTeamId(t.id)}
                >
                  <strong>{t.name}</strong>
                  <span>目前 {t.memberCount} 人</span>
                </button>
              );
            })}
          </div>
          {errorFor('team')}
        </div>
      )}

      <div className="field">
        <label className="field-label" htmlFor="join-nickname">暱稱</label>
        <input
          id="join-nickname"
          data-testid="join-nickname"
          className={`input${error?.field === 'nickname' ? ' has-error' : ''}`}
          autoComplete="nickname"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
        />
        {errorFor('nickname')}
        <p className="hint">1–20 字，只能用中文、英文字母或數字；同組內不能重複。</p>
      </div>

      <button data-testid="join-submit" type="submit" className="btn btn-primary btn-block btn-join" disabled={!canSubmit}>
        加入
      </button>
    </form>
  );
}
