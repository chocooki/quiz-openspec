import type { TeacherView } from '@quiz/shared';
import type { ReactNode } from 'react';
import { formatAnswers, formatTime } from '../format';
import { useServerClock } from '../hooks/useServerClock';

export function StatusGrid({ view }: { view: TeacherView }) {
  const now = useServerClock(view.serverNow)();
  const populatedTeams = view.teams.filter((team) => team.members.length > 0);
  return (
    <section className="card status-grid-card" data-testid="status-grid">
      <div className="card-head"><h2>即時作答狀況</h2><span className="status-legend">— 未送出 / #2 順位 / ★ 得主 / 判定中 / 已撤回 / ✗ 判錯</span></div>
      <div className="status-grid-scroll">
        <table className="status-grid-table"><thead><tr><th>組別</th>{view.questions.map((question) => {
          const remaining = question.windowEndsAt === null ? 0 : Math.max(0, (question.windowEndsAt - now) / 1000);
          return <th key={question.id}>第 {question.number} 題 <span data-testid={`question-state-${question.number}`} className={`question-state state-${question.state}`}>{question.state === 'window' ? `判定中 ${remaining.toFixed(1)} s` : question.state === 'open' ? '開放作答' : '已判定'}</span></th>;
        })}</tr></thead><tbody>{populatedTeams.map((team) => <tr key={team.id}><th>{team.name}<small>{team.score} 分 · {team.members.filter((member) => member.online).length} 人在線</small></th>{view.questions.map((question) => {
          const cell = view.cells.find((item) => item.questionId === question.id && item.teamId === team.id);
          const submission = cell?.submission;
          let body: ReactNode = '—';
          if (submission) body = submission.status === 'withdrawn' ? <span className="withdrawn">已撤回</span> : <><strong>{formatAnswers(submission.answers, question)}</strong><small>{submission.submittedBy} · {formatTime(submission.serverTime)}</small><span className={`cell-status ${submission.isWinner ? 'winner' : ''}`}>{submission.isWinner ? '★ 得主' : submission.rank ? `#${submission.rank}` : '判定中'}</span></>;
          return <td data-testid={`status-cell-${question.number}-${team.index}`} key={question.id} className={submission?.isWinner ? 'is-winner' : ''}>{body}</td>;
        })}</tr>)}</tbody></table>
      </div>
      <p className="status-grid-note">時間為伺服器收到送出的時間。</p>
    </section>
  );
}
