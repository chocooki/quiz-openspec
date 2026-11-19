import {
  AppError,
  DEFAULT_FAIRNESS_MODE,
  DEFAULT_TEAM_COUNT,
  DEFAULT_WINDOW_SEC,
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
} from '@quiz/shared';
import type { Repo } from '../db/repo.js';
import { assertPhase, nextPhase } from '../domain/phase.js';
import { projectTeacherView, projectTeamView, type SessionAggregate } from '../domain/projections.js';
import type { Clock } from '../ports/clock.js';
import type { IdGen } from '../ports/ids.js';
import type { Scheduler } from '../ports/scheduler.js';
import type { SheetsGateway } from '../ports/sheetsGateway.js';
import type { Broadcaster } from '../realtime/broadcaster.js';
import { parseSpreadsheetInput } from '../sheets/a1.js';
import { parseGuidedNotes, summarize } from '../sheets/parser.js';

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

  /** 組出 SessionAggregate；drafts、submissions 仍為 []（003） */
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
      drafts: [],
      submissions: [],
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
}
