import type { Phase } from '@quiz/shared';

// TECH_SPEC §10.4：準備中／等待開始／搶答中／已結束
export const PHASE_LABEL: Record<Phase, string> = {
  SETUP: '準備中',
  READY: '等待開始',
  RUNNING: '搶答中',
  ENDED: '已結束',
};

export function PhaseBadge({ phase }: { phase: Phase }) {
  return (
    <span data-testid="phase-badge" className={`phase-badge phase-${phase.toLowerCase()}`}>
      <span className="dot" aria-hidden="true" />
      {PHASE_LABEL[phase]}
    </span>
  );
}
