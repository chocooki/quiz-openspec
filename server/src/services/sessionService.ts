import {
  AppError,
  DEFAULT_FAIRNESS_MODE,
  DEFAULT_TEAM_COUNT,
  DEFAULT_WINDOW_SEC,
  WITHDRAW_LIMIT_MS,
  MAX_TEAM_COUNT,
  MAX_WINDOW_SEC,
  MIN_TEAM_COUNT,
  MIN_WINDOW_SEC,
  nicknameKey,
  normalizeNickname,
  normalizeRoomCode,
  type FairnessMode,
  type ImportSummary,
  type Member,
  type PublicSessionInfo,
  type Session,
  type Team,
  type TeacherView,
  type TeamView,
  type Draft,
  type Submission,
  type CellWrite,
} from '@quiz/shared';
import type { Repo } from '../db/repo.js';
import { assertPhase, nextPhase } from '../domain/phase.js';
import { projectTeacherView, projectTeamView, type SessionAggregate } from '../domain/projections.js';
import { nextOrderKey } from '../domain/settlement.js';
import { sortFairCandidates, assignOrderKeys } from '../domain/settlement.js';
import { orderSubmissions, teamScores, winnerOf } from '../domain/ranking.js';
import type { Clock } from '../ports/clock.js';
import type { IdGen } from '../ports/ids.js';
import type { Scheduler } from '../ports/scheduler.js';
import type { SheetsGateway } from '../ports/sheetsGateway.js';
import type { Broadcaster } from '../realtime/broadcaster.js';
import { parseSpreadsheetInput } from '../sheets/a1.js';
import { parseGuidedNotes, summarize } from '../sheets/parser.js';
import { buildExportWrites, buildRestoreWrites } from '../sheets/exporter.js';
import { buildResultsCsv } from '../export/csv.js';
import { buildCsvRows } from '../domain/projections.js';
import { validateAnswers } from '@quiz/shared';

// TECH_SPEC §7.9。001 實作：createSession、getCurrentSession、getTeacherView、updateSettings、
// getPublicInfo、join、resolveMember、getTeamView、setOnline（以及 design D12 的 loadAggregate）；
// 002 實作：importSheet。

export interface ServiceDeps {
  repo: Repo; clock: Clock; scheduler: Scheduler; ids: IdGen;
  sheets: SheetsGateway; broadcaster: Broadcaster;
}

export interface SettingsInput { teamCount?: number; fairnessMode?: FairnessMode; windowSec?: number }

const MAX_ROOM_CODE_ATTEMPTS = 10;

function teamName(index: number): string {
  return `第 ${index} 組`;
}

function assertIntInRange(value: unknown, min: number, max: number): void {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new AppError('INVALID_INPUT');
  }
}

function validateSettings(input: SettingsInput): void {
  if (input.teamCount !== undefined) assertIntInRange(input.teamCount, MIN_TEAM_COUNT, MAX_TEAM_COUNT);
  if (input.windowSec !== undefined) assertIntInRange(input.windowSec, MIN_WINDOW_SEC, MAX_WINDOW_SEC);
  if (input.fairnessMode !== undefined && input.fairnessMode !== 'speed' && input.fairnessMode !== 'fair') {
    throw new AppError('INVALID_INPUT');
  }
}

export class SessionService {
  /** 上線狀態只存記憶體（memberId） */
  private readonly online = new Set<string>();

  constructor(private readonly deps: ServiceDeps) {}

  // ---------- 老師 ----------

  createSession(input: SettingsInput): TeacherView {
    validateSettings(input);
    const { repo, clock, ids, broadcaster } = this.deps;
    const teamCount = input.teamCount ?? DEFAULT_TEAM_COUNT;
    const fairnessMode = input.fairnessMode ?? DEFAULT_FAIRNESS_MODE;
    const windowSec = input.windowSec ?? DEFAULT_WINDOW_SEC;

    let roomCode: string | null = null;
    for (let i = 0; i < MAX_ROOM_CODE_ATTEMPTS; i++) {
      const candidate = ids.roomCode();
      if (!repo.roomCodeExists(candidate)) {
        roomCode = candidate;
        break;
      }
    }
    if (roomCode === null) throw new Error('無法產生不重複的房間碼');

    const session: Session = {
      id: ids.id('ses'),
      roomCode,
      phase: 'SETUP',
      spreadsheetId: null,
      sheetTitle: null,
      fairnessMode,
      windowSec,
      teamCount,
      round: 1,
      createdAt: clock.now(),
      startedAt: null,
      endedAt: null,
    };
    repo.transaction(() => {
      repo.insertSession(session);
      for (let i = 1; i <= teamCount; i++) {
        repo.insertTeam({ id: ids.id('team'), sessionId: session.id, index: i, name: teamName(i) });
      }
    });
    broadcaster.publish(session.id);
    return this.getTeacherView(session.id);
  }

  /** 最新建立的活動；沒有活動回 null */
  getCurrentSession(): TeacherView | null {
    const latest = this.deps.repo.getLatestSession();
    return latest ? this.getTeacherView(latest.id) : null;
  }

  getTeacherView(sessionId: string): TeacherView {
    return projectTeacherView(this.loadAggregate(sessionId), this.deps.clock.now());
  }

  updateSettings(sessionId: string, input: SettingsInput): TeacherView {
    const { repo, ids, broadcaster } = this.deps;
    const session = this.requireSession(sessionId);
    assertPhase(session.phase, 'updateSettings');
    validateSettings(input);

    repo.transaction(() => {
      const patch: Partial<Session> = {};
      if (input.fairnessMode !== undefined) patch.fairnessMode = input.fairnessMode;
      if (input.windowSec !== undefined) patch.windowSec = input.windowSec;
      if (input.teamCount !== undefined && input.teamCount !== session.teamCount) {
        const teams = repo.listTeams(sessionId);
        const newCount = input.teamCount;
        if (newCount > teams.length) {
          for (let i = teams.length + 1; i <= newCount; i++) {
            repo.insertTeam({ id: ids.id('team'), sessionId, index: i, name: teamName(i) });
          }
        } else {
          const removed = teams.filter((t) => t.index > newCount);
          if (removed.some((t) => repo.countMembers(t.id) > 0)) throw new AppError('TEAM_HAS_MEMBERS');
          repo.deleteTeams(removed.map((t) => t.id));
        }
        patch.teamCount = newCount;
      }
      repo.updateSession(sessionId, patch);
    });
    broadcaster.publish(sessionId);
    return this.getTeacherView(sessionId);
  }

  /**
   * 匯入 Guided Notes（design D6）。所有可能失敗的步驟都在交易前完成，
   * 任何錯誤都不改變 phase 與既有題目，也不推播。
   */
  async importSheet(
    sessionId: string,
    spreadsheetInput: string,
  ): Promise<{ view: TeacherView; summary: ImportSummary }> {
    const { repo, ids, sheets, broadcaster } = this.deps;
    const session = this.requireSession(sessionId);
    assertPhase(session.phase, 'import');
    const spreadsheetId = parseSpreadsheetInput(spreadsheetInput);
    const snapshot = await sheets.fetchSnapshot(spreadsheetId);
    const result = parseGuidedNotes(snapshot);
    const summary = summarize(result);

    repo.transaction(() => {
      // await 期間 phase 可能已改變
      const current = this.requireSession(sessionId);
      assertPhase(current.phase, 'import');
      repo.deleteQuestionsBySession(sessionId);
      for (const q of result.questions) {
        const questionId = ids.id('q');
        repo.insertQuestion({
          id: questionId,
          sessionId,
          number: q.number,
          isGroup: q.isGroup,
          subCount: q.slots.length,
          state: 'open',
          windowEndsAt: null,
        });
        for (const s of q.slots) {
          repo.insertSlot({
            id: ids.id('slot'),
            questionId,
            subNo: s.subNo,
            sheetTitle: s.sheetTitle,
            row: s.row,
            col: s.col,
            a1: s.a1,
            prefix: s.prefix,
            originalValue: s.originalValue,
          });
        }
      }
      repo.updateSession(sessionId, {
        spreadsheetId,
        sheetTitle: result.sheetTitle,
        importSummary: summary,
        phase: nextPhase(current.phase, 'import'),
      });
    });

    broadcaster.publish(sessionId);
    return { view: this.getTeacherView(sessionId), summary };
  }

  start(sessionId: string): TeacherView {
    const { repo, clock, broadcaster } = this.deps;
    const session = this.requireSession(sessionId);
    assertPhase(session.phase, 'start');
    const questions = repo.listQuestions(sessionId);
    if (questions.length === 0) throw new AppError('NO_QUESTIONS');
    const now = clock.now();
    repo.transaction(() => {
      for (const question of questions) repo.updateQuestion(question.id, { state: 'open', windowEndsAt: null });
      repo.updateSession(sessionId, { phase: 'RUNNING', startedAt: now, endedAt: null });
    });
    broadcaster.publish(sessionId);
    return this.getTeacherView(sessionId);
  }

  end(sessionId: string): TeacherView {
    const { repo, clock, scheduler, broadcaster } = this.deps;
    const session = this.requireSession(sessionId);
    assertPhase(session.phase, 'end');
    const windows = repo.listQuestions(sessionId)
      .filter((question) => question.state === 'window')
      .sort((a, b) => (a.windowEndsAt ?? 0) - (b.windowEndsAt ?? 0) || a.number - b.number);
    for (const question of windows) this.settleWindow(question.id);
    scheduler.cancelAll();
    repo.transaction(() => {
      repo.updateSession(sessionId, { phase: 'ENDED', endedAt: clock.now() });
    });
    broadcaster.publish(sessionId);
    return this.getTeacherView(sessionId);
  }

  reset(sessionId: string): TeacherView {
    const { repo, broadcaster } = this.deps;
    const session = this.requireSession(sessionId);
    assertPhase(session.phase, 'reset');
    const memberIds = repo.listMembersBySession(sessionId).map((member) => member.id);
    repo.transaction(() => {
      repo.deleteDraftsBySession(sessionId);
      repo.deleteSubmissionsBySession(sessionId);
      for (const question of repo.listQuestions(sessionId)) {
        repo.updateQuestion(question.id, { state: 'open', windowEndsAt: null });
      }
      repo.updateSession(sessionId, {
        phase: 'READY',
        round: session.round + 1,
        startedAt: null,
        endedAt: null,
      });
    });
    for (const memberId of memberIds) this.online.delete(memberId);
    this.deps.scheduler.cancelAll();
    broadcaster.publish(sessionId);
    return this.getTeacherView(sessionId);
  }

  rejectWinner(sessionId: string, questionId: string): TeacherView {
    const { repo, broadcaster } = this.deps;
    const session = this.requireSession(sessionId);
    assertPhase(session.phase, 'rejectWinner');
    let hasReplacement = false;
    repo.transaction(() => {
      const question = this.findQuestion(sessionId, questionId);
      const submissions = repo.listSubmissionsByQuestion(question.id);
      const winner = winnerOf(submissions);
      if (!winner) throw new AppError('NO_WINNER');

      repo.updateSubmission(winner.id, { status: 'rejected' });
      const replacement = orderSubmissions(submissions)
        .find((submission) => submission.id !== winner.id && submission.status === 'active' && submission.orderKey !== null);
      hasReplacement = replacement !== undefined;
    });
    if (!hasReplacement) throw new AppError('NO_WINNER');
    broadcaster.publish(sessionId);
    return this.getTeacherView(sessionId);
  }

  async exportToSheet(sessionId: string): Promise<{ updatedCells: number; writes: CellWrite[] }> {
    const { sheets } = this.deps;
    const session = this.requireSession(sessionId);
    assertPhase(session.phase, 'export');
    if (!session.spreadsheetId) throw new AppError('SHEETS_NOT_FOUND');
    const aggregate = this.loadAggregate(sessionId);
    const winners = new Map(
      aggregate.questions.map((question) => {
        const winner = winnerOf(aggregate.submissions.filter((submission) => submission.questionId === question.id));
        return [question.id, winner] as const;
      }).filter((entry): entry is readonly [string, Submission] => entry[1] !== null),
    );
    const writes = buildExportWrites(aggregate.slots, aggregate.questions, winners);
    await sheets.writeCells(session.spreadsheetId, writes);
    return { updatedCells: writes.length, writes };
  }

  async restoreSheet(sessionId: string): Promise<{ updatedCells: number }> {
    const { sheets } = this.deps;
    const session = this.requireSession(sessionId);
    assertPhase(session.phase, 'restore');
    if (!session.spreadsheetId) throw new AppError('SHEETS_NOT_FOUND');
    const writes = buildRestoreWrites(this.loadAggregate(sessionId).slots);
    await sheets.writeCells(session.spreadsheetId, writes);
    return { updatedCells: writes.length };
  }

  exportCsv(sessionId: string): string {
    const session = this.requireSession(sessionId);
    assertPhase(session.phase, 'csv');
    return buildResultsCsv(buildCsvRows(this.loadAggregate(sessionId)));
  }

  // ---------- 學生 ----------

  getPublicInfo(roomCode: string): PublicSessionInfo {
    const session = this.requireSessionByRoomCode(roomCode);
    const { repo } = this.deps;
    return {
      roomCode: session.roomCode,
      phase: session.phase,
      teams: repo.listTeams(session.id).map((t) => ({ id: t.id, name: t.name, memberCount: repo.countMembers(t.id) })),
    };
  }

  join(
    roomCode: string,
    input: { teamId: string; nickname: string },
  ): { token: string; memberId: string; teamId: string; sessionId: string } {
    const { repo, clock, ids, broadcaster } = this.deps;
    const session = this.requireSessionByRoomCode(roomCode);
    assertPhase(session.phase, 'join');
    const team: Team | null = repo.getTeam(input.teamId);
    if (!team || team.sessionId !== session.id) throw new AppError('TEAM_NOT_FOUND');
    const nickname = normalizeNickname(input.nickname);
    const key = nicknameKey(nickname);
    const now = clock.now();
    const member: Member = {
      id: ids.id('mem'),
      teamId: team.id,
      nickname,
      token: ids.token(),
      joinedAt: now,
      lastSeenAt: now,
    };
    repo.insertMember(member, key); // 組內重複 → NICKNAME_TAKEN
    broadcaster.publish(session.id, { teacher: true, teamIds: [team.id] });
    return { token: member.token, memberId: member.id, teamId: team.id, sessionId: session.id };
  }

  /** 無效 → UNAUTHORIZED */
  resolveMember(token: string): Member & { sessionId: string } {
    const member = typeof token === 'string' && token !== '' ? this.deps.repo.getMemberByToken(token) : null;
    if (!member) throw new AppError('UNAUTHORIZED');
    return member;
  }

  getTeamView(memberToken: string): TeamView {
    const member = this.resolveMember(memberToken);
    return projectTeamView(this.loadAggregate(member.sessionId), member.teamId, this.deps.clock.now());
  }

  updateDraft(memberToken: string, questionId: string, answers: string[]): void {
    const member = this.resolveMember(memberToken);
    const session = this.requireSession(member.sessionId);
    assertPhase(session.phase, 'draft');
    const question = this.findQuestion(session.id, questionId);
    if (!Array.isArray(answers) || answers.length !== question.subCount || answers.some((answer) => typeof answer !== 'string')) {
      throw new AppError('INVALID_INPUT');
    }
    if (answers.some((answer) => answer.length > 200)) throw new AppError('ANSWER_TOO_LONG');
    const hasLiveSubmission = this.deps.repo.listSubmissionsByQuestion(question.id)
      .some((submission) => submission.teamId === member.teamId && (submission.status === 'active' || submission.status === 'rejected'));
    if (hasLiveSubmission) throw new AppError('ALREADY_SUBMITTED');
    this.deps.repo.transaction(() => {
      const current = this.requireSession(member.sessionId);
      assertPhase(current.phase, 'draft');
      const liveSubmission = this.deps.repo.listSubmissionsByQuestion(question.id)
        .some((submission) => submission.teamId === member.teamId && (submission.status === 'active' || submission.status === 'rejected'));
      if (liveSubmission) throw new AppError('ALREADY_SUBMITTED');
      const draft: Draft = {
        teamId: member.teamId,
        questionId: question.id,
        answers: [...answers],
        updatedBy: member.id,
        updatedAt: this.deps.clock.now(),
      };
      this.deps.repo.upsertDraft(draft);
    });
    this.deps.broadcaster.publish(session.id, { teacher: false, teamIds: [member.teamId] });
  }

  submit(
    memberToken: string,
    questionId: string,
    answers: string[],
  ): { submissionId: string; serverTime: number; withdrawableUntil: number } {
    const member = this.resolveMember(memberToken);
    const { repo, clock, ids, scheduler, broadcaster } = this.deps;
    const session = this.requireSession(member.sessionId);
    assertPhase(session.phase, 'submit');
    let scheduleAt: number | null = null;
    const now = clock.now();
    let result: { submissionId: string; serverTime: number; withdrawableUntil: number };
    repo.transaction(() => {
      const current = this.requireSession(member.sessionId);
      assertPhase(current.phase, 'submit');
      const question = this.findQuestion(current.id, questionId);
      const validated = validateAnswers(answers, question.subCount, question.isGroup);
      const submissions = repo.listSubmissionsByQuestion(question.id);
      if (submissions.some((submission) =>
        submission.teamId === member.teamId && (submission.status === 'active' || submission.status === 'rejected'))) {
        throw new AppError('ALREADY_SUBMITTED');
      }
      const seq = repo.nextSubmissionSeq();
      let orderKey: number | null = null;
      if (current.fairnessMode === 'speed') {
        orderKey = nextOrderKey(submissions);
        repo.updateQuestion(question.id, { state: 'settled', windowEndsAt: null });
      } else if (question.state === 'open') {
        scheduleAt = now + current.windowSec * 1000;
        repo.updateQuestion(question.id, { state: 'window', windowEndsAt: scheduleAt });
      } else if (question.state === 'settled') {
        orderKey = nextOrderKey(submissions);
      }
      const submission: Submission = {
        id: ids.id('sub'),
        sessionId: current.id,
        questionId: question.id,
        teamId: member.teamId,
        memberId: member.id,
        answers: validated,
        serverTime: now,
        seq,
        status: 'active',
        orderKey,
        withdrawnAt: null,
      };
      repo.insertSubmission(submission);
      repo.deleteDraft(member.teamId, question.id);
      result = {
        submissionId: submission.id,
        serverTime: now,
        withdrawableUntil: now + WITHDRAW_LIMIT_MS,
      };
    });
    if (scheduleAt !== null) {
      scheduler.schedule(`window:${questionId}`, scheduleAt, () => this.settleDueWindows(member.sessionId));
    }
    broadcaster.publish(member.sessionId);
    return result!;
  }

  withdraw(memberToken: string, submissionId: string): void {
    const member = this.resolveMember(memberToken);
    const { repo, clock, scheduler, broadcaster } = this.deps;
    const session = this.requireSession(member.sessionId);
    assertPhase(session.phase, 'withdraw');
    const submission = repo.getSubmission(submissionId);
    if (!submission || submission.sessionId !== session.id || submission.teamId !== member.teamId) {
      throw new AppError('SUBMISSION_NOT_FOUND');
    }
    if (submission.status !== 'active') throw new AppError('INVALID_STATE');
    const now = clock.now();
    if (now - submission.serverTime > WITHDRAW_LIMIT_MS) throw new AppError('WITHDRAW_WINDOW_EXPIRED');
    const question = this.findQuestion(session.id, submission.questionId);
    repo.transaction(() => {
      repo.updateSubmission(submission.id, { status: 'withdrawn', withdrawnAt: now });
      if (question.state === 'window') {
        const remaining = repo.listSubmissionsByQuestion(question.id)
          .some((candidate) => candidate.status === 'active' && candidate.orderKey === null && candidate.id !== submission.id);
        if (!remaining) repo.updateQuestion(question.id, { state: 'open', windowEndsAt: null });
      }
    });
    if (question.state === 'window' && repo.getSubmission(submission.id)?.status === 'withdrawn') {
      const currentQuestion = this.findQuestion(session.id, question.id);
      if (currentQuestion.state === 'open') scheduler.cancel(`window:${question.id}`);
    }
    broadcaster.publish(session.id);
  }

  settleWindow(questionId: string): void {
    const { repo, broadcaster } = this.deps;
    const sessionId = this.findQuestionSessionId(questionId);
    let changed = false;
    repo.transaction(() => {
      const question = this.findQuestion(sessionId, questionId);
      if (question.state !== 'window') return;
      changed = true;
      const submissions = repo.listSubmissionsByQuestion(questionId);
      const candidates = submissions.filter((submission) => submission.status === 'active' && submission.orderKey === null);
      if (candidates.length === 0) {
        repo.updateQuestion(questionId, { state: 'open', windowEndsAt: null });
        return;
      }
      const allSubmissions = repo.listSubmissionsBySession(sessionId);
      const byQuestion = new Map<string, Submission[]>();
      for (const submission of allSubmissions) {
        const list = byQuestion.get(submission.questionId) ?? [];
        list.push(submission);
        byQuestion.set(submission.questionId, list);
      }
      const scores = teamScores(repo.listTeams(sessionId), byQuestion);
      const sorted = sortFairCandidates(candidates, scores);
      const keys = assignOrderKeys(sorted, nextOrderKey(submissions));
      for (const [id, orderKey] of keys) repo.updateSubmission(id, { orderKey });
      repo.updateQuestion(questionId, { state: 'settled', windowEndsAt: null });
    });
    if (changed) broadcaster.publish(sessionId);
  }

  recover(): void {
    this.online.clear();
    const now = this.deps.clock.now();
    for (const session of this.deps.repo.listSessionsByPhase('RUNNING')) {
      const windows = this.deps.repo.listQuestions(session.id)
        .filter((question) => question.state === 'window')
        .sort((a, b) => (a.windowEndsAt ?? 0) - (b.windowEndsAt ?? 0) || a.number - b.number);
      for (const question of windows) {
        if (question.windowEndsAt !== null && question.windowEndsAt <= now) {
          this.settleWindow(question.id);
        } else if (question.windowEndsAt !== null) {
          this.deps.scheduler.schedule(`window:${question.id}`, question.windowEndsAt, () => this.settleDueWindows(session.id));
        }
      }
    }
  }

  // ---------- 連線狀態 ----------

  setOnline(memberId: string, online: boolean): void {
    const { repo, clock, broadcaster } = this.deps;
    const member = repo.getMemberById(memberId);
    if (!member) return;
    const wasOnline = this.online.has(memberId);
    if (online) this.online.add(memberId);
    else this.online.delete(memberId);
    repo.updateMemberLastSeen(memberId, clock.now());
    if (wasOnline !== online) {
      broadcaster.publish(member.sessionId, { teacher: true, teamIds: [member.teamId] });
    }
  }

  // ---------- 內部輔助（design D12） ----------

  /** 組出供 HTTP、Socket 與投影共用的持久化 aggregate。 */
  loadAggregate(sessionId: string): SessionAggregate {
    const { repo } = this.deps;
    const session = this.requireSession(sessionId);
    const members = repo.listMembersBySession(sessionId);
    return {
      session,
      questions: repo.listQuestions(sessionId),
      slots: repo.listSlotsBySession(sessionId),
      importSummary: repo.getImportSummary(sessionId),
      teams: repo.listTeams(sessionId),
      members,
      drafts: repo.listDraftsBySession(sessionId),
      submissions: repo.listSubmissionsBySession(sessionId),
      onlineMemberIds: new Set(members.filter((m) => this.online.has(m.id)).map((m) => m.id)),
    };
  }

  private requireSession(sessionId: string): Session {
    const session = this.deps.repo.getSession(sessionId);
    if (!session) throw new AppError('SESSION_NOT_FOUND');
    return session;
  }

  private requireSessionByRoomCode(roomCode: string): Session {
    const session = this.deps.repo.getSessionByRoomCode(normalizeRoomCode(roomCode));
    if (!session) throw new AppError('SESSION_NOT_FOUND');
    return session;
  }

  private findQuestion(sessionId: string, questionId: string) {
    const question = this.deps.repo.listQuestions(sessionId).find((candidate) => candidate.id === questionId);
    if (!question) throw new AppError('QUESTION_NOT_FOUND');
    return question;
  }

  private findQuestionSessionId(questionId: string): string {
    const row = this.deps.repo.db.prepare('SELECT session_id FROM questions WHERE id = $questionId').get({ $questionId: questionId }) as
      { session_id?: string } | undefined;
    if (!row?.session_id) throw new AppError('QUESTION_NOT_FOUND');
    return row.session_id;
  }

  private settleDueWindows(sessionId: string): void {
    const now = this.deps.clock.now();
    const due = this.deps.repo.listQuestions(sessionId)
      .filter((question) => question.state === 'window' && question.windowEndsAt !== null && question.windowEndsAt <= now)
      .sort((a, b) => (a.windowEndsAt! - b.windowEndsAt!) || a.number - b.number);
    for (const question of due) this.settleWindow(question.id);
  }
}
