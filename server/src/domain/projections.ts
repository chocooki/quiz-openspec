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
} from '@quiz/shared';

// TECH_SPEC §7.8。002 起投影題目資訊（questionInfo）與 importSummary（design D7）；
// cells 為 []、drafts／mySubmissions 為 {}、results 為 null、score 為 0、winnerTeamId 為 null（003、004）。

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
  return {
    session: { ...agg.session },
    questions: sortedQuestions(agg).map((q) => ({
      ...questionInfo(q, agg.slots),
      state: q.state,
      windowEndsAt: q.windowEndsAt,
      winnerTeamId: null,
    })),
    teams: sortedTeams(agg).map((t) => ({ ...t, score: 0, members: membersOf(agg, t.id) })),
    cells: [],
    importSummary: agg.importSummary ?? null,
    serverNow: now,
  };
}

export function projectTeamView(agg: SessionAggregate, teamId: string, now: number): TeamView {
  const team = agg.teams.find((t) => t.id === teamId);
  if (!team) throw new AppError('TEAM_NOT_FOUND');
  return {
    session: { roomCode: agg.session.roomCode, phase: agg.session.phase, round: agg.session.round },
    team: { id: team.id, name: team.name, members: membersOf(agg, team.id) },
    questions: sortedQuestions(agg).map((q) => questionInfo(q, agg.slots)),
    drafts: {},
    mySubmissions: {},
    results: null,
    serverNow: now,
  };
}
