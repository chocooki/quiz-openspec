import type { TeacherView } from '@quiz/shared';

// TECH_SPEC §10.4、UI_SPEC §4.6：team-member-count-{index} 元素只放數字
export function TeamList({ teams }: { teams: TeacherView['teams'] }) {
  const total = teams.reduce((sum, t) => sum + t.members.length, 0);
  return (
    <section className="card" aria-labelledby="teams-title">
      <div className="card-head">
        <h2 id="teams-title">組別</h2>
        <span className="muted small">已加入 {total} 人</span>
      </div>
      {teams.map((team) => {
        const count = team.members.length;
        return (
          <div key={team.id} className="team-row" data-testid={`team-row-${team.index}`}>
            <div className="team-row-head">
              <span className="team-row-name">{team.name}</span>
              {count > 0 ? (
                <span className="team-row-count">
                  <span data-testid={`team-member-count-${team.index}`}>{count}</span> 人
                </span>
              ) : (
                <span className="team-row-count">
                  <span data-testid={`team-member-count-${team.index}`} className="visually-hidden">0</span>
                  尚無組員
                </span>
              )}
            </div>
            {count > 0 && (
              <div className="chips">
                {team.members.map((m) => (
                  <span key={m.id} className={m.online ? 'chip' : 'chip offline'}>
                    <span className="online-dot" aria-hidden="true" />
                    {m.online ? m.nickname : `${m.nickname} · 離線`}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
