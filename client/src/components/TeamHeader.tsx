import type { TeamView } from '@quiz/shared';
import { PhaseBadge } from './PhaseBadge';

// TECH_SPEC §10.4、UI_SPEC §5.1：組名＋PhaseBadge；「我是 暱稱」＋組員膠囊（上線綠點）
export function TeamHeader({ view, me }: { view: TeamView; me: { id: string; nickname: string } }) {
  return (
    <header className="student-topbar">
      <div className="student-topbar-row">
        <span data-testid="team-name" className="team-name">{view.team.name}</span>
        <PhaseBadge phase={view.session.phase} />
      </div>
      <div className="student-me">
        <span>
          我是 <strong data-testid="my-nickname">{me.nickname}</strong>
        </span>
        <span className="sep" aria-hidden="true" />
        <div data-testid="team-members" className="chips" aria-label="組員">
          {view.team.members.map((m) => (
            <span key={m.id} className={m.online ? 'chip' : 'chip offline'}>
              <span className="online-dot" aria-hidden="true" />
              {m.nickname}
            </span>
          ))}
        </div>
      </div>
    </header>
  );
}
