import type { Phase } from '@quiz/shared';
import { describe, expect, it } from 'vitest';
import { assertPhase, nextPhase, type Action } from '../../src/domain/phase.js';

const PHASES: Phase[] = ['SETUP', 'READY', 'RUNNING', 'ENDED'];

// TECH_SPEC §6 表格（測試自行列出，不引用實作的對照表）
const TABLE: Record<Action, Phase[]> = {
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
  join: ['SETUP', 'READY', 'RUNNING', 'ENDED'],
};

const CASES = (Object.keys(TABLE) as Action[]).flatMap((action) =>
  PHASES.map((phase) => ({ action, phase, allowed: TABLE[action].includes(phase) })),
);

describe('phase', () => {
  it('UT-PHASE-01 共 52 個組合', () => {
    expect(CASES).toHaveLength(52);
  });

  it.each(CASES)('UT-PHASE-01 assertPhase($phase, $action) 允許=$allowed', ({ action, phase, allowed }) => {
    if (allowed) {
      expect(() => assertPhase(phase, action)).not.toThrow();
    } else {
      expect(() => assertPhase(phase, action)).toThrowError(expect.objectContaining({ code: 'INVALID_PHASE' }));
    }
  });

  it('UT-PHASE-02 nextPhase 合法轉移', () => {
    expect(nextPhase('SETUP', 'import')).toBe('READY');
    expect(nextPhase('READY', 'import')).toBe('READY');
    expect(nextPhase('READY', 'start')).toBe('RUNNING');
    expect(nextPhase('RUNNING', 'end')).toBe('ENDED');
    expect(nextPhase('ENDED', 'reset')).toBe('READY');
  });

  it('UT-PHASE-03 nextPhase 非法組合 → INVALID_PHASE', () => {
    const illegal: [Phase, 'import' | 'start' | 'end' | 'reset'][] = [
      ['SETUP', 'start'],
      ['SETUP', 'end'],
      ['READY', 'reset'],
      ['RUNNING', 'import'],
      ['ENDED', 'start'],
    ];
    for (const [phase, action] of illegal) {
      expect(() => nextPhase(phase, action)).toThrowError(expect.objectContaining({ code: 'INVALID_PHASE' }));
    }
  });
});
