import {
  AppError,
  type AnswerSlot,
  type Draft,
  type ImportSummary,
  type Member,
  type Question,
  type QuestionInfo,
  type Session,
  type Submission,
  type Team,
  type TeacherView,
  type TeamView,
  type Results,
} from '@quiz/shared';
import { WITHDRAW_LIMIT_MS } from '@quiz/shared';
import { rankSubmissions, teamScores, winnerOf } from './ranking.js';
import type { CsvRow } from '../export/csv.js';

// TECH_SPEC §7.8。002 起投影題目資訊（questionInfo）與 importSummary（design D7）；
export interface SessionAggregate {
  session: Session; questions: Question[]; slots: AnswerSlot[]; teams: Team[];
  members: Member[]; drafts: Draft[]; submissions: Submission[]; onlineMemberIds: Set<string>;
  /** 最近一次匯入的摘要（選填；缺少時視為 null，design「契約擴充」） */
  importSummary?: ImportSummary | null;
}

/** 題目資訊：只含 id、題號、是否題組、子題數、子題標籤（FR-02、FR-10） */
export function questionInfo(q: Question, slots: AnswerSlot[]): QuestionInfo {
  const own = slots.filter((s) => s.questionId === q.id).sort((a, b) => a.subNo - b.subNo);
  return {
    id: q.id,
    number: q.number,
    isGroup: q.isGroup,
    subCount: q.subCount,
    subLabels: q.isGroup ? own.map((s) => s.prefix || `（${s.subNo}）`) : [''],
  };
}

function sortedQuestions(agg: SessionAggregate): Question[] {
  return [...agg.questions].sort((a, b) => a.number - b.number);
}

function membersOf(agg: SessionAggregate, teamId: string): { id: string; nickname: string; online: boolean }[] {
  return agg.members
    .filter((m) => m.teamId === teamId)
    .map((m) => ({ id: m.id, nickname: m.nickname, online: agg.onlineMemberIds.has(m.id) }));
}

function sortedTeams(agg: SessionAggregate): Team[] {
  return [...agg.teams].sort((a, b) => a.index - b.index);
}

export function projectTeacherView(agg: SessionAggregate, now: number): TeacherView {
  const submissionsByQuestion = new Map<string, typeof agg.submissions>();
  for (const submission of agg.submissions) {
    const list = submissionsByQuestion.get(submission.questionId) ?? [];
    list.push(submission);
    submissionsByQuestion.set(submission.questionId, list);
  }
  const scores = teamScores(agg.teams, submissionsByQuestion);
  const memberNames = new Map(agg.members.map((member) => [member.id, member.nickname]));
  const cells = sortedQuestions(agg).flatMap((question) => {
    const ranked = rankSubmissions(submissionsByQuestion.get(question.id) ?? []);
    const rankById = new Map(ranked.map((submission) => [submission.id, submission]));
    return sortedTeams(agg).map((team) => {
      const latest = (submissionsByQuestion.get(question.id) ?? [])
        .filter((submission) => submission.teamId === team.id)
        .sort((a, b) => b.seq - a.seq)[0];
      const rankedLatest = latest ? rankById.get(latest.id) : undefined;
      return {
        questionId: question.id,
        teamId: team.id,
        submission: latest ? {
          id: latest.id,
          answers: [...latest.answers],
          submittedBy: memberNames.get(latest.memberId) ?? '',
          serverTime: latest.serverTime,
          status: latest.status,
          rank: rankedLatest?.rank ?? null,
          isWinner: rankedLatest?.isWinner ?? false,
        } : null,
      };
    });
  });
  return {
    session: { ...agg.session },
    questions: sortedQuestions(agg).map((q) => ({
      ...questionInfo(q, agg.slots),
      state: q.state,
      windowEndsAt: q.windowEndsAt,
      winnerTeamId: winnerOf(submissionsByQuestion.get(q.id) ?? [])?.teamId ?? null,
    })),
    teams: sortedTeams(agg).map((t) => ({ ...t, score: scores.get(t.id) ?? 0, members: membersOf(agg, t.id) })),
    cells,
    importSummary: agg.importSummary ?? null,
    serverNow: now,
  };
}

export function projectTeamView(agg: SessionAggregate, teamId: string, now: number): TeamView {
  const team = agg.teams.find((t) => t.id === teamId);
  if (!team) throw new AppError('TEAM_NOT_FOUND');
  const drafts = Object.fromEntries(
    agg.drafts
      .filter((draft) => draft.teamId === teamId)
      .map((draft) => [draft.questionId, {
        answers: [...draft.answers], updatedBy: draft.updatedBy, updatedAt: draft.updatedAt,
      }]),
  );
  const mySubmissions = Object.fromEntries(
    sortedQuestions(agg).flatMap((question) => {
      const latest = agg.submissions
        .filter((submission) => submission.teamId === teamId && submission.questionId === question.id)
        .sort((a, b) => b.seq - a.seq)[0];
      if (!latest) return [];
      return [[question.id, {
        id: latest.id,
        answers: [...latest.answers],
        submittedBy: agg.members.find((member) => member.id === latest.memberId)?.nickname ?? '',
        serverTime: latest.serverTime,
        status: latest.status,
        withdrawableUntil: latest.status === 'active' ? latest.serverTime + WITHDRAW_LIMIT_MS : null,
      }]];
    }),
  );
  return {
    session: { roomCode: agg.session.roomCode, phase: agg.session.phase, round: agg.session.round },
    team: { id: team.id, name: team.name, members: membersOf(agg, team.id) },
    questions: sortedQuestions(agg).map((q) => questionInfo(q, agg.slots)),
    drafts,
    mySubmissions,
    results: agg.session.phase === 'ENDED' ? buildResults(agg) : null,
    serverNow: now,
  };
}

export function buildResults(agg: SessionAggregate): Results {
  const teamById = new Map(agg.teams.map((team) => [team.id, team]));
  const memberById = new Map(agg.members.map((member) => [member.id, member]));
  const questions = sortedQuestions(agg).map((question) => {
    const submissions = agg.submissions.filter((submission) => submission.questionId === question.id);
    const ranked = rankSubmissions(submissions);
    const winning = winnerOf(submissions);
    const toResult = (submission: typeof agg.submissions[number], rank: number, isWinner: boolean) => ({
      rank,
      teamId: submission.teamId,
      teamName: teamById.get(submission.teamId)?.name ?? '',
      answers: [...submission.answers],
      submittedBy: memberById.get(submission.memberId)?.nickname ?? '',
      serverTime: submission.serverTime,
      status: submission.status as 'active' | 'rejected',
      isWinner,
    });
    return {
      questionId: question.id,
      number: question.number,
      isGroup: question.isGroup,
      subLabels: questionInfo(question, agg.slots).subLabels,
      winner: winning ? {
        teamId: winning.teamId,
        teamName: teamById.get(winning.teamId)?.name ?? '',
        answers: [...winning.answers],
        submittedBy: memberById.get(winning.memberId)?.nickname ?? '',
      } : null,
      ranking: ranked.map((submission) => toResult(submission, submission.rank, submission.isWinner)),
    };
  });
  const submissionsByQuestion = new Map<string, typeof agg.submissions>();
  for (const submission of agg.submissions) {
    const list = submissionsByQuestion.get(submission.questionId) ?? [];
    list.push(submission);
    submissionsByQuestion.set(submission.questionId, list);
  }

  const scores = teamScores(agg.teams, submissionsByQuestion);
  return {
    questions,
    scores: sortedTeams(agg)
      .map((team) => ({ teamId: team.id, teamName: team.name, score: scores.get(team.id) ?? 0 }))
      .sort((a, b) => b.score - a.score || (teamById.get(a.teamId)?.index ?? 0) - (teamById.get(b.teamId)?.index ?? 0)),
  };
}

export function buildCsvRows(agg: SessionAggregate): CsvRow[] {
  const teamById = new Map(agg.teams.map((team) => [team.id, team]));
  const memberById = new Map(agg.members.map((member) => [member.id, member]));
  const rows: CsvRow[] = [];

  for (const question of agg.questions) {
    const rankedById = new Map(rankSubmissions(
      agg.submissions.filter((submission) => submission.questionId === question.id),
    ).map((submission) => [submission.id, submission]));
    for (const submission of agg.submissions.filter((item) => item.questionId === question.id)) {
      const ranked = rankedById.get(submission.id);
      submission.answers.forEach((answer, index) => rows.push({
        questionNumber: question.number,
        subNo: index + 1,
        teamName: teamById.get(submission.teamId)?.name ?? '',
        submittedBy: memberById.get(submission.memberId)?.nickname ?? '',
        answer,
        serverTime: submission.serverTime,
        rank: ranked?.rank ?? null,
        status: submission.status,
        isWinner: ranked?.isWinner ?? false,
      }));
    }
  }

  return rows.sort((a, b) =>
    a.questionNumber - b.questionNumber
    || (a.rank === null ? 1 : b.rank === null ? -1 : a.rank - b.rank)
    || a.serverTime - b.serverTime
    || a.subNo - b.subNo,
  );
}
