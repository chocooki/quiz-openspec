import { AppError, type FairnessMode, type Member, type Phase, type Session, type Team } from '@quiz/shared';
import { withTransaction, type Db } from './db.js';

// 本 change（001）只實作 sessions、teams、members 的存取；其餘資料表屬於後續 change。

type Row = Record<string, unknown>;

export interface Repo {
  readonly db: Db;
  transaction<T>(fn: () => T): T;
  // sessions
  insertSession(s: Session): void;
  getSession(id: string): Session | null;
  getSessionByRoomCode(code: string): Session | null;
  getLatestSession(): Session | null;
  roomCodeExists(code: string): boolean;
  updateSession(id: string, patch: Partial<Omit<Session, 'id'>>): void;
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
      if (sets.length === 0) return;
      run(`UPDATE sessions SET ${sets.join(', ')} WHERE id = $id`, params);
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
  };
}
