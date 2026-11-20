import {
  AppError,
  type AnswerSlot,
  type Draft,
  type FairnessMode,
  type ImportSummary,
  type Member,
  type Phase,
  type Question,
  type QuestionState,
  type Session,
  type Submission,
  type SubmissionStatus,
  type Team,
} from '@quiz/shared';
import { withTransaction, type Db } from './db.js';

// 001：sessions、teams、members；002：questions、answer_slots、sessions.import_summary（design D5）。
type Row = Record<string, unknown>;

/** updateSession 的 patch：Session 欄位之外另可寫入 import_summary（TECH_SPEC §5 既有欄位） */
export type SessionPatch = Partial<Omit<Session, 'id'>> & { importSummary?: ImportSummary | null };

export interface Repo {
  readonly db: Db;
  transaction<T>(fn: () => T): T;
  // sessions
  insertSession(s: Session): void;
  getSession(id: string): Session | null;
  getSessionByRoomCode(code: string): Session | null;
  getLatestSession(): Session | null;
  listSessionsByPhase(phase: Phase): Session[];
  roomCodeExists(code: string): boolean;
  updateSession(id: string, patch: SessionPatch): void;
  getImportSummary(sessionId: string): ImportSummary | null;
  // questions、answer_slots
  insertQuestion(q: Question): void;
  listQuestions(sessionId: string): Question[];
  updateQuestion(id: string, patch: { state?: QuestionState; windowEndsAt?: number | null }): void;
  insertSlot(s: AnswerSlot): void;
  listSlotsBySession(sessionId: string): AnswerSlot[];
  /** answer_slots、drafts、submissions 由 ON DELETE CASCADE 一併刪除 */
  deleteQuestionsBySession(sessionId: string): void;
  // teams
  insertTeam(t: Team): void;
  listTeams(sessionId: string): Team[];
  getTeam(id: string): Team | null;
  deleteTeams(ids: string[]): void;
  // members
  insertMember(m: Member, nicknameKey: string): void;
  getMemberByToken(token: string): (Member & { sessionId: string }) | null;
  getMemberById(id: string): (Member & { sessionId: string }) | null;
  listMembersBySession(sessionId: string): Member[];
  countMembers(teamId: string): number;
  updateMemberLastSeen(id: string, lastSeenAt: number): void;
  // drafts
  upsertDraft(draft: Draft): void;
  getDraft(teamId: string, questionId: string): Draft | null;
  listDraftsBySession(sessionId: string): Draft[];
  deleteDraft(teamId: string, questionId: string): void;
  deleteDraftsBySession(sessionId: string): void;
  // submissions
  insertSubmission(submission: Submission): void;
  getSubmission(id: string): Submission | null;
  listSubmissionsBySession(sessionId: string): Submission[];
  listSubmissionsByQuestion(questionId: string): Submission[];
  updateSubmission(id: string, patch: { status?: SubmissionStatus; orderKey?: number | null; withdrawnAt?: number | null }): void;
  deleteSubmissionsBySession(sessionId: string): void;
  nextSubmissionSeq(): number;
}

const SESSION_COLUMNS: Record<keyof Omit<Session, 'id'>, string> = {
  roomCode: 'room_code',
  phase: 'phase',
  spreadsheetId: 'spreadsheet_id',
  sheetTitle: 'sheet_title',
  fairnessMode: 'fairness_mode',
  windowSec: 'window_sec',
  teamCount: 'team_count',
  round: 'round',
  createdAt: 'created_at',
  startedAt: 'started_at',
  endedAt: 'ended_at',
};

function toSession(r: Row): Session {
  return {
    id: r.id as string,
    roomCode: r.room_code as string,
    phase: r.phase as Phase,
    spreadsheetId: (r.spreadsheet_id as string | null) ?? null,
    sheetTitle: (r.sheet_title as string | null) ?? null,
    fairnessMode: r.fairness_mode as FairnessMode,
    windowSec: r.window_sec as number,
    teamCount: r.team_count as number,
    round: r.round as number,
    createdAt: r.created_at as number,
    startedAt: (r.started_at as number | null) ?? null,
    endedAt: (r.ended_at as number | null) ?? null,
  };
}

function toTeam(r: Row): Team {
  return { id: r.id as string, sessionId: r.session_id as string, index: r.idx as number, name: r.name as string };
}

function toMember(r: Row): Member {
  return {
    id: r.id as string,
    teamId: r.team_id as string,
    nickname: r.nickname as string,
    token: r.token as string,
    joinedAt: r.joined_at as number,
    lastSeenAt: r.last_seen_at as number,
  };
}

function toQuestion(r: Row): Question {
  return {
    id: r.id as string,
    sessionId: r.session_id as string,
    number: r.number as number,
    isGroup: (r.is_group as number) === 1,
    subCount: r.sub_count as number,
    state: r.state as QuestionState,
    windowEndsAt: (r.window_ends_at as number | null) ?? null,
  };
}

function toSlot(r: Row): AnswerSlot {
  return {
    id: r.id as string,
    questionId: r.question_id as string,
    subNo: r.sub_no as number,
    sheetTitle: r.sheet_title as string,
    row: r.row as number,
    col: r.col as number,
    a1: r.a1 as string,
    prefix: r.prefix as string,
    originalValue: r.original_value as string,
  };
}

function toDraft(r: Row): Draft {
  return {
    teamId: r.team_id as string,
    questionId: r.question_id as string,
    answers: JSON.parse(r.answers as string) as string[],
    updatedBy: r.updated_by as string,
    updatedAt: r.updated_at as number,
  };
}

function toSubmission(r: Row): Submission {
  return {
    id: r.id as string,
    sessionId: r.session_id as string,
    questionId: r.question_id as string,
    teamId: r.team_id as string,
    memberId: r.member_id as string,
    answers: JSON.parse(r.answers as string) as string[],
    serverTime: r.server_time as number,
    seq: r.seq as number,
    status: r.status as SubmissionStatus,
    orderKey: (r.order_key as number | null) ?? null,
    withdrawnAt: (r.withdrawn_at as number | null) ?? null,
  };
}

function isUniqueViolation(err: unknown, target: string): boolean {
  return err instanceof Error && err.message.includes('UNIQUE constraint failed') && err.message.includes(target);
}

export function createRepo(db: Db): Repo {
  const get = (sql: string, params: Record<string, string | number | null> = {}): Row | undefined =>
    db.prepare(sql).get(params) as Row | undefined;
  const all = (sql: string, params: Record<string, string | number | null> = {}): Row[] =>
    db.prepare(sql).all(params) as Row[];
  const run = (sql: string, params: Record<string, string | number | null> = {}): void => {
    db.prepare(sql).run(params);
  };

  const memberWithSession = (r: Row | undefined): (Member & { sessionId: string }) | null =>
    r ? { ...toMember(r), sessionId: r.session_id as string } : null;

  return {
    db,
    transaction: (fn) => withTransaction(db, fn),

    insertSession(s) {
      run(
        `INSERT INTO sessions (id, room_code, phase, spreadsheet_id, sheet_title, fairness_mode, window_sec,
           team_count, round, created_at, started_at, ended_at)
         VALUES ($id, $roomCode, $phase, $spreadsheetId, $sheetTitle, $fairnessMode, $windowSec,
           $teamCount, $round, $createdAt, $startedAt, $endedAt)`,
        {
          $id: s.id,
          $roomCode: s.roomCode,
          $phase: s.phase,
          $spreadsheetId: s.spreadsheetId,
          $sheetTitle: s.sheetTitle,
          $fairnessMode: s.fairnessMode,
          $windowSec: s.windowSec,
          $teamCount: s.teamCount,
          $round: s.round,
          $createdAt: s.createdAt,
          $startedAt: s.startedAt,
          $endedAt: s.endedAt,
        },
      );
    },
    getSession(id) {
      const r = get('SELECT * FROM sessions WHERE id = $id', { $id: id });
      return r ? toSession(r) : null;
    },
    getSessionByRoomCode(code) {
      const r = get('SELECT * FROM sessions WHERE room_code = $code', { $code: code });
      return r ? toSession(r) : null;
    },
    getLatestSession() {
      const r = get('SELECT * FROM sessions ORDER BY created_at DESC, rowid DESC LIMIT 1');
      return r ? toSession(r) : null;
    },
    listSessionsByPhase(phase) {
      return all('SELECT * FROM sessions WHERE phase = $phase ORDER BY created_at, rowid', { $phase: phase }).map(toSession);
    },
    roomCodeExists(code) {
      return get('SELECT 1 AS found FROM sessions WHERE room_code = $code', { $code: code }) !== undefined;
    },
    updateSession(id, patch) {
      const sets: string[] = [];
      const params: Record<string, string | number | null> = { $id: id };
      for (const [key, column] of Object.entries(SESSION_COLUMNS)) {
        if (key in patch) {
          sets.push(`${column} = $${key}`);
          params[`$${key}`] = (patch as Record<string, string | number | null>)[key];
        }
      }
      if ('importSummary' in patch) {
        sets.push('import_summary = $importSummary');
        params.$importSummary = patch.importSummary == null ? null : JSON.stringify(patch.importSummary);
      }
      if (sets.length === 0) return;
      run(`UPDATE sessions SET ${sets.join(', ')} WHERE id = $id`, params);
    },
    getImportSummary(sessionId) {
      const r = get('SELECT import_summary FROM sessions WHERE id = $id', { $id: sessionId });
      const raw = r?.import_summary as string | null | undefined;
      return raw ? (JSON.parse(raw) as ImportSummary) : null;
    },

    insertQuestion(q) {
      run(
        `INSERT INTO questions (id, session_id, number, is_group, sub_count, state, window_ends_at)
         VALUES ($id, $sessionId, $number, $isGroup, $subCount, $state, $windowEndsAt)`,
        {
          $id: q.id,
          $sessionId: q.sessionId,
          $number: q.number,
          $isGroup: q.isGroup ? 1 : 0,
          $subCount: q.subCount,
          $state: q.state,
          $windowEndsAt: q.windowEndsAt,
        },
      );
    },
    listQuestions(sessionId) {
      return all('SELECT * FROM questions WHERE session_id = $sessionId ORDER BY number', {
        $sessionId: sessionId,
      }).map(toQuestion);
    },
    updateQuestion(id, patch) {
      const sets: string[] = [];
      const params: Record<string, string | number | null> = { $id: id };
      if ('state' in patch) {
        sets.push('state = $state');
        params.$state = patch.state ?? null;
      }
      if ('windowEndsAt' in patch) {
        sets.push('window_ends_at = $windowEndsAt');
        params.$windowEndsAt = patch.windowEndsAt ?? null;
      }
      if (sets.length > 0) run(`UPDATE questions SET ${sets.join(', ')} WHERE id = $id`, params);
    },
    insertSlot(s) {
      run(
        `INSERT INTO answer_slots (id, question_id, sub_no, sheet_title, row, col, a1, prefix, original_value)
         VALUES ($id, $questionId, $subNo, $sheetTitle, $row, $col, $a1, $prefix, $originalValue)`,
        {
          $id: s.id,
          $questionId: s.questionId,
          $subNo: s.subNo,
          $sheetTitle: s.sheetTitle,
          $row: s.row,
          $col: s.col,
          $a1: s.a1,
          $prefix: s.prefix,
          $originalValue: s.originalValue,
        },
      );
    },
    listSlotsBySession(sessionId) {
      return all(
        `SELECT s.* FROM answer_slots s JOIN questions q ON q.id = s.question_id
         WHERE q.session_id = $sessionId ORDER BY q.number, s.sub_no`,
        { $sessionId: sessionId },
      ).map(toSlot);
    },
    deleteQuestionsBySession(sessionId) {
      run('DELETE FROM questions WHERE session_id = $sessionId', { $sessionId: sessionId });
    },

    insertTeam(t) {
      run('INSERT INTO teams (id, session_id, idx, name) VALUES ($id, $sessionId, $idx, $name)', {
        $id: t.id,
        $sessionId: t.sessionId,
        $idx: t.index,
        $name: t.name,
      });
    },
    listTeams(sessionId) {
      return all('SELECT * FROM teams WHERE session_id = $sessionId ORDER BY idx', { $sessionId: sessionId }).map(toTeam);
    },
    getTeam(id) {
      const r = get('SELECT * FROM teams WHERE id = $id', { $id: id });
      return r ? toTeam(r) : null;
    },
    deleteTeams(ids) {
      const stmt = db.prepare('DELETE FROM teams WHERE id = $id');
      for (const id of ids) stmt.run({ $id: id });
    },

    insertMember(m, nicknameKey) {
      try {
        run(
          `INSERT INTO members (id, team_id, nickname, nickname_key, token, joined_at, last_seen_at)
           VALUES ($id, $teamId, $nickname, $nicknameKey, $token, $joinedAt, $lastSeenAt)`,
          {
            $id: m.id,
            $teamId: m.teamId,
            $nickname: m.nickname,
            $nicknameKey: nicknameKey,
            $token: m.token,
            $joinedAt: m.joinedAt,
            $lastSeenAt: m.lastSeenAt,
          },
        );
      } catch (err) {
        if (isUniqueViolation(err, 'members.team_id')) throw new AppError('NICKNAME_TAKEN');
        throw err;
      }
    },
    getMemberByToken(token) {
      return memberWithSession(
        get(
          `SELECT m.*, t.session_id FROM members m JOIN teams t ON t.id = m.team_id WHERE m.token = $token`,
          { $token: token },
        ),
      );
    },
    getMemberById(id) {
      return memberWithSession(
        get(`SELECT m.*, t.session_id FROM members m JOIN teams t ON t.id = m.team_id WHERE m.id = $id`, { $id: id }),
      );
    },
    listMembersBySession(sessionId) {
      return all(
        `SELECT m.* FROM members m JOIN teams t ON t.id = m.team_id
         WHERE t.session_id = $sessionId ORDER BY m.joined_at, m.rowid`,
        { $sessionId: sessionId },
      ).map(toMember);
    },
    countMembers(teamId) {
      const r = get('SELECT COUNT(*) AS n FROM members WHERE team_id = $teamId', { $teamId: teamId });
      return Number(r?.n ?? 0);
    },
    updateMemberLastSeen(id, lastSeenAt) {
      run('UPDATE members SET last_seen_at = $t WHERE id = $id', { $id: id, $t: lastSeenAt });
    },
    upsertDraft(draft) {
      run(
        `INSERT INTO drafts (team_id, question_id, answers, updated_by, updated_at)
         VALUES ($teamId, $questionId, $answers, $updatedBy, $updatedAt)
         ON CONFLICT(team_id, question_id) DO UPDATE SET
           answers = excluded.answers, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
        {
          $teamId: draft.teamId,
          $questionId: draft.questionId,
          $answers: JSON.stringify(draft.answers),
          $updatedBy: draft.updatedBy,
          $updatedAt: draft.updatedAt,
        },
      );
    },
    getDraft(teamId, questionId) {
      const r = get('SELECT * FROM drafts WHERE team_id = $teamId AND question_id = $questionId', {
        $teamId: teamId,
        $questionId: questionId,
      });
      return r ? toDraft(r) : null;
    },
    listDraftsBySession(sessionId) {
      return all(
        `SELECT d.* FROM drafts d JOIN questions q ON q.id = d.question_id
         WHERE q.session_id = $sessionId ORDER BY q.number, d.team_id`,
        { $sessionId: sessionId },
      ).map(toDraft);
    },
    deleteDraft(teamId, questionId) {
      run('DELETE FROM drafts WHERE team_id = $teamId AND question_id = $questionId', { $teamId: teamId, $questionId: questionId });
    },
    deleteDraftsBySession(sessionId) {
      run(
        `DELETE FROM drafts WHERE question_id IN (SELECT id FROM questions WHERE session_id = $sessionId)`,
        { $sessionId: sessionId },
      );
    },
    insertSubmission(submission) {
      try {
        run(
          `INSERT INTO submissions
           (id, session_id, question_id, team_id, member_id, answers, server_time, seq, status, order_key, withdrawn_at)
           VALUES ($id, $sessionId, $questionId, $teamId, $memberId, $answers, $serverTime, $seq, $status, $orderKey, $withdrawnAt)`,
          {
            $id: submission.id,
            $sessionId: submission.sessionId,
            $questionId: submission.questionId,
            $teamId: submission.teamId,
            $memberId: submission.memberId,
            $answers: JSON.stringify(submission.answers),
            $serverTime: submission.serverTime,
            $seq: submission.seq,
            $status: submission.status,
            $orderKey: submission.orderKey,
            $withdrawnAt: submission.withdrawnAt,
          },
        );
      } catch (err) {
        if (isUniqueViolation(err, 'submissions.team_id, submissions.question_id')) {
          throw new AppError('ALREADY_SUBMITTED');
        }
        throw err;
      }
    },
    getSubmission(id) {
      const r = get('SELECT * FROM submissions WHERE id = $id', { $id: id });
      return r ? toSubmission(r) : null;
    },
    listSubmissionsBySession(sessionId) {
      return all('SELECT * FROM submissions WHERE session_id = $sessionId ORDER BY seq', { $sessionId: sessionId }).map(toSubmission);
    },
    listSubmissionsByQuestion(questionId) {
      return all('SELECT * FROM submissions WHERE question_id = $questionId ORDER BY seq', { $questionId: questionId }).map(toSubmission);
    },
    updateSubmission(id, patch) {
      const sets: string[] = [];
      const params: Record<string, string | number | null> = { $id: id };
      if ('status' in patch) {
        sets.push('status = $status');
        params.$status = patch.status ?? null;
      }
      if ('orderKey' in patch) {
        sets.push('order_key = $orderKey');
        params.$orderKey = patch.orderKey ?? null;
      }
      if ('withdrawnAt' in patch) {
        sets.push('withdrawn_at = $withdrawnAt');
        params.$withdrawnAt = patch.withdrawnAt ?? null;
      }
      if (sets.length > 0) run(`UPDATE submissions SET ${sets.join(', ')} WHERE id = $id`, params);
    },
    deleteSubmissionsBySession(sessionId) {
      run('DELETE FROM submissions WHERE session_id = $sessionId', { $sessionId: sessionId });
    },
    nextSubmissionSeq() {
      const r = get('SELECT COALESCE(MAX(seq), 0) + 1 AS next_seq FROM submissions');
      return Number(r?.next_seq ?? 1);
    },
  };
}
