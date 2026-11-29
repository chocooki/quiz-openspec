import { useEffect, useRef, useState } from 'react';
import type { QuestionInfo, SubmissionStatus, TeamView } from '@quiz/shared';
import { formatTime } from '../format';

type Submission = TeamView['mySubmissions'][string];
export function AnswerCard({ question, phase, draft, submission, serverNow, onDraft, onSubmit, onWithdraw }: {
  question: QuestionInfo;
  phase: TeamView['session']['phase'];
  draft?: TeamView['drafts'][string];
  submission?: Submission;
  serverNow: number;
  onDraft: (answers: string[]) => void;
  onSubmit: () => void;
  onWithdraw: () => void;
}) {
  const offset = useRef(serverNow - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset.current);
  useEffect(() => {
    offset.current = serverNow - Date.now();
    const timer = setInterval(() => setNow(Date.now() + offset.current), 250);
    return () => clearInterval(timer);
  }, [serverNow]);
  const answers = submission?.status === 'withdrawn'
    ? draft?.answers ?? submission.answers
    : submission?.answers ?? draft?.answers ?? question.subLabels.map(() => '');
  const editable = phase === 'RUNNING' && (!submission || submission.status === 'withdrawn');
  const complete = answers.every((answer) => answer.trim().length > 0);
  const remaining = submission?.withdrawableUntil ? Math.max(0, Math.ceil((submission.withdrawableUntil - now) / 1000)) : 0;
  const status: SubmissionStatus | undefined = submission?.status;
  return <section className={`card answer-card${status === 'rejected' ? ' is-rejected' : ''}`} data-testid={`answer-card-${question.number}`}>
    <div className="answer-card-head"><h2>第 {question.number} 題 {question.isGroup && <span className="question-tag">題組</span>}</h2><span>{phase === 'ENDED' ? '已結束' : status === 'withdrawn' ? '已撤回 · 可重新送出' : status === 'active' ? (remaining > 0 ? '已送出' : `已送出 ${formatTime(submission?.serverTime ?? 0, false)}`) : ''}</span></div>
    <div className="answer-fields">{answers.map((answer, index) => <label key={index}><span>{question.subLabels[index] || ''}</span><input data-testid={`answer-input-${question.number}-${index + 1}`} className="input" value={answer} disabled={!editable} placeholder={phase === 'RUNNING' ? '' : '等待老師開始'} onChange={(event) => { const next = [...answers]; next[index] = event.target.value; onDraft(next); }} /></label>)}</div>
    {status === 'active' && remaining > 0 && <><p className="answer-meta">{submission?.submittedBy} · {formatTime(submission?.serverTime ?? 0, false)}</p><button data-testid={`btn-withdraw-${question.number}`} className="btn btn-secondary" onClick={onWithdraw}>撤回（<span data-testid={`withdraw-countdown-${question.number}`}>{remaining} 秒</span>）</button></>}
    {status === 'active' && remaining <= 0 && <p className="answer-meta">已送出 {formatTime(submission?.serverTime ?? 0, false)}</p>}
    {status === 'withdrawn' && <p className="answer-meta">重新送出以新的時間計算順位</p>}
    {status === 'rejected' && <p className="rejected-message">老師判定此答案錯誤</p>}
    {status === 'rejected' && <p className="answer-meta">此題不能再送出</p>}
    {question.isGroup && editable && <p className="hint">題組要填完所有子題才能送出</p>}
    <button data-testid={`btn-submit-${question.number}`} className="btn btn-primary btn-block" disabled={!editable || !complete} onClick={onSubmit}>送出第 {question.number} 題</button>
  </section>;
}
