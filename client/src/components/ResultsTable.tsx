import type { TeacherView } from '@quiz/shared';
import { formatAnswers } from '../format';

export function ResultsTable({ view, onReject }: {
  view: TeacherView;
  onReject: (questionId: string) => void;
}) {
  const scores = [...view.teams].sort((a, b) => b.score - a.score || a.index - b.index);
  return <section className="card results-card" data-testid="results-table">
    <div className="card-head"><h2>分數</h2></div>
    <div className="score-list">
      {scores.map((team, index) => <div className={`score-card${index === 0 && team.score > 0 ? ' score-card-top' : ''}`} data-testid={`score-${team.index}`} key={team.id}>
        <strong>{team.name}</strong><span>{team.score} 分</span>
      </div>)}
    </div>
    <div className="results-table-scroll">
      <table className="results-table-grid"><thead><tr><th>題號</th><th>得主</th><th>得主答案</th><th>各組順位</th><th>操作</th></tr></thead><tbody>
        {view.questions.map((question) => {
          const submissions = view.cells
            .filter((cell) => cell.questionId === question.id && cell.submission && cell.submission.status !== 'withdrawn')
            .map((cell) => ({ ...cell, submission: cell.submission! }))
            .sort((a, b) => (a.submission.rank ?? Number.MAX_SAFE_INTEGER) - (b.submission.rank ?? Number.MAX_SAFE_INTEGER));
          const winner = submissions.find((cell) => cell.submission.isWinner);
          return <tr key={question.id}>
            <th>第 {question.number} 題</th>
            <td data-testid={`result-winner-${question.number}`}>{winner ? <span className="winner-label">★ {view.teams.find((team) => team.id === winner.teamId)?.name}</span> : '無'}</td>
            <td>{winner && <><strong>{formatAnswers(winner.submission.answers, question)}</strong><small>送出者 {winner.submission.submittedBy}</small></>}</td>
            <td>{submissions.length === 0 ? '—' : submissions.map((cell) => {
              const team = view.teams.find((item) => item.id === cell.teamId);
              return <span className={cell.submission.status === 'rejected' ? 'rejected-text' : ''} key={cell.submission.id}>
                {cell.submission.rank}. {team?.name}{cell.submission.status === 'rejected' && ' ✗ 判錯'}
              </span>;
            })}</td>
            <td><button data-testid={`btn-reject-${question.number}`} className="btn btn-secondary btn-sm btn-reject" disabled={!winner} onClick={() => onReject(question.id)}>判錯</button></td>
          </tr>;
        })}
      </tbody></table>
    </div>
    <p className="results-note">判錯後，原得主扣 1 分，由下一順位遞補並加 1 分；學生端結果同步更新。</p>
  </section>;
}
