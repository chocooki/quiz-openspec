import type { TeacherView } from '@quiz/shared';

function modeText(view: TeacherView): string {
  return view.session.fairnessMode === 'fair' ? `公平模式（視窗 ${view.session.windowSec} 秒）` : '純速度';
}

export function ControlBar({ view, busy, onStart, onEnd, onReset }: {
  view: TeacherView;
  busy?: boolean;
  onStart: () => void;
  onEnd: () => void;
  onReset: () => void;
}) {
  const { phase } = view.session;
  return (
    <section className="card controlbar" aria-label="控制列">
      <div>
        <p className="controlbar-meta">第 {view.session.round} 輪 · {modeText(view)}</p>
        <p className="controlbar-title">
          {phase === 'SETUP' ? '請先匯入 Guided Notes' : phase === 'READY' ? `已匯入 ${view.questions.length} 題，等待學生加入` : phase === 'RUNNING' ? '搶答進行中' : '本輪搶答已結束'}
        </p>
        {phase === 'ENDED' && <p className="controlbar-warning">重新開始一輪會清除本輪紀錄，請先下載 CSV</p>}
      </div>
      <div className="controlbar-actions">
        <button data-testid={phase === 'SETUP' ? undefined : 'btn-start'} className="btn btn-primary" disabled={busy || phase !== 'READY'} onClick={onStart}>開始搶答</button>
        <button data-testid="btn-end" className="btn btn-danger" disabled={busy || phase !== 'RUNNING'} onClick={onEnd}>結束搶答</button>
        <button data-testid="btn-reset" className="btn btn-secondary" disabled={busy || phase !== 'ENDED'} onClick={onReset}>重新開始</button>
      </div>
    </section>
  );
}
