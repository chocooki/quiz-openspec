import type { TeamView } from '@quiz/shared';
import { formatAnswers } from '../format';

export function StudentResults({ view }: { view: TeamView }) {
  if (!view.results) return null;
  const score = view.results.scores.find((item) => item.teamId === view.team.id)?.score ?? 0;
  return <section className="student-results" data-testid="student-results">
    <section className="student-score-card"><p>本組成績</p><h2>{view.team.name}</h2><strong>{score}</strong></section>
    {view.results.questions.map((question) => {
      const mine = question.ranking.find((item) => item.teamId === view.team.id);
      return <article className="card student-result-card" data-testid={`student-result-${question.number}`} key={question.questionId}>
        <div className="answer-card-head"><h2>第 {question.number} 題 {question.isGroup && <span className="question-tag">題組</span>}</h2>{question.winner?.teamId === view.team.id && <span className="winner-label">★ 本組得分</span>}</div>
        <div className={`student-winner ${question.winner?.teamId === view.team.id ? 'is-winner' : ''}`}>
          {question.winner ? <><small>得主 {question.winner.teamName} · {question.winner.submittedBy}</small><strong>{formatAnswers(question.winner.answers, { subLabels: question.subLabels })}</strong></> : <span>無人得分 · 沒有組別送出</span>}
        </div>
        <div className="student-ranking"><strong>順位</strong>{question.ranking.map((item) => <div className={item.status === 'rejected' ? 'rejected-text' : ''} key={item.teamId}>{item.rank}. {item.teamName}{' '}{formatAnswers(item.answers, { subLabels: question.subLabels })}{item.status === 'rejected' && ' ✗ 判錯'}</div>)}</div>
        {!mine && <p className="answer-meta">本組未送出此題</p>}
      </article>;
    })}
  </section>;
}
