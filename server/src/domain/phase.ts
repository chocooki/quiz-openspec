import { AppError, type Phase } from '@quiz/shared';

// TECH_SPEC §6：階段狀態機
export type Action = 'import' | 'updateSettings' | 'start' | 'end' | 'reset'
  | 'draft' | 'submit' | 'withdraw' | 'rejectWinner' | 'export' | 'restore' | 'csv' | 'join';

const ALL: Phase[] = ['SETUP', 'READY', 'RUNNING', 'ENDED'];

export const ALLOWED_PHASES: Readonly<Record<Action, readonly Phase[]>> = {
  import: ['SETUP', 'READY'],
  updateSettings: ['SETUP', 'READY'],
  start: ['READY'],
  end: ['RUNNING'],
  reset: ['ENDED'],
  draft: ['RUNNING'],
  submit: ['RUNNING'],
  withdraw: ['RUNNING'],
  rejectWinner: ['RUNNING', 'ENDED'],
  export: ['ENDED'],
  csv: ['ENDED'],
  restore: ['READY', 'ENDED'],
  join: ALL,
};

const NEXT: Record<'import' | 'start' | 'end' | 'reset', Phase> = {
  import: 'READY',
  start: 'RUNNING',
  end: 'ENDED',
  reset: 'READY',
};

/** 不允許時 throw AppError('INVALID_PHASE') */
export function assertPhase(phase: Phase, action: Action): void {
  if (!ALLOWED_PHASES[action].includes(phase)) {
    throw new AppError('INVALID_PHASE');
  }
}

export function nextPhase(phase: Phase, action: 'import' | 'start' | 'end' | 'reset'): Phase {
  assertPhase(phase, action);
  return NEXT[action];
}
