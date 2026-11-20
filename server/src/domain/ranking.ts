import type { RankedSubmission, Submission, Team } from '@quiz/shared';

function compare(a: Submission, b: Submission): number {
  if (a.orderKey !== b.orderKey) {
    if (a.orderKey === null) return 1;
    if (b.orderKey === null) return -1;
    return a.orderKey - b.orderKey;
  }
  return a.serverTime - b.serverTime || a.seq - b.seq;
}

export function orderSubmissions(subs: Submission[]): Submission[] {
  return subs.filter((sub) => sub.status !== 'withdrawn').sort(compare);
}

export function rankSubmissions(subs: Submission[]): RankedSubmission[] {
  const ordered = orderSubmissions(subs);
  return ordered.map((submission, index) => ({
    ...submission,
    rank: index + 1,
    isWinner: submission.status === 'active' && submission.orderKey !== null && index === ordered.findIndex(
      (candidate) => candidate.status === 'active' && candidate.orderKey !== null,
    ),
  }));
}

export function winnerOf(subs: Submission[]): Submission | null {
  const ranked = rankSubmissions(subs);
  return ranked.find((submission) => submission.isWinner) ?? null;
}

export function teamScores(teams: Team[], subsByQuestion: Map<string, Submission[]>): Map<string, number> {
  const scores = new Map(teams.map((team) => [team.id, 0]));
  for (const submissions of subsByQuestion.values()) {
    const winner = winnerOf(submissions);
    if (winner) scores.set(winner.teamId, (scores.get(winner.teamId) ?? 0) + 1);
  }
  return scores;
}
