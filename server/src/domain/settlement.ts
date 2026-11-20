import type { Submission } from '@quiz/shared';

export function sortFairCandidates(cands: Submission[], scores: Map<string, number>): Submission[] {
  return [...cands].sort((a, b) =>
    (scores.get(a.teamId) ?? 0) - (scores.get(b.teamId) ?? 0)
    || a.serverTime - b.serverTime
    || a.seq - b.seq,
  );
}

export function assignOrderKeys(sorted: Submission[], startAt: number): Map<string, number> {
  return new Map(sorted.map((submission, index) => [submission.id, startAt + index]));
}

export function nextOrderKey(subs: Submission[]): number {
  return Math.max(0, ...subs.map((submission) => submission.orderKey ?? 0)) + 1;
}
