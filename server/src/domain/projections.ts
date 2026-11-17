import {
  AppError,
  type AnswerSlot,
  type Draft,
  type Member,
  type Question,
  type Session,
  type Submission,
  type Team,
  type TeacherView,
  type TeamView,
} from '@quiz/shared';

// TECH_SPEC §7.8。001 只投影 session、teams、members 與上線狀態；
// questions／cells 為 []、drafts／mySubmissions 為 {}、results／importSummary 為 null、score 為 0（TECH_SPEC §14.1）。

export interface SessionAggregate {
  session: Session; questions: Question[]; slots: AnswerSlot[]; teams: Team[];
  members: Member[]; drafts: Draft[]; submissions: Submission[]; onlineMemberIds: Set<string>;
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
  return {
    session: { ...agg.session },
    questions: [],
    teams: sortedTeams(agg).map((t) => ({ ...t, score: 0, members: membersOf(agg, t.id) })),
    cells: [],
    importSummary: null,
    serverNow: now,
  };
}

export function projectTeamView(agg: SessionAggregate, teamId: string, now: number): TeamView {
  const team = agg.teams.find((t) => t.id === teamId);
  if (!team) throw new AppError('TEAM_NOT_FOUND');
  return {
    session: { roomCode: agg.session.roomCode, phase: agg.session.phase, round: agg.session.round },
    team: { id: team.id, name: team.name, members: membersOf(agg, team.id) },
    questions: [],
    drafts: {},
    mySubmissions: {},
    results: null,
    serverNow: now,
  };
}
