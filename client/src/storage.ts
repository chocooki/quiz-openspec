// TECH_SPEC §10.2：所有 storage 讀寫必須 try/catch（無痕模式可能丟例外）

export interface StoredMember { token: string; roomCode: string; memberId: string }
export interface StoredTeacher { token: string }

const MEMBER_KEY = 'quiz.member';
const TEACHER_KEY = 'quiz.teacher';

function getStore(kind: 'local' | 'session'): Storage | null {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function remove(kind: 'local' | 'session', key: string): void {
  try {
    getStore(kind)?.removeItem(key);
  } catch {
    /* 忽略 */
  }
}

function load<T>(kind: 'local' | 'session', key: string, isValid: (v: unknown) => v is T): T | null {
  let raw: string | null;
  try {
    raw = getStore(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (isValid(value)) return value;
  } catch {
    /* JSON 壞掉：清除並回傳 null */
  }
  remove(kind, key);
  return null;
}

function save(kind: 'local' | 'session', key: string, value: unknown): void {
  try {
    getStore(kind)?.setItem(key, JSON.stringify(value));
  } catch {
    /* 忽略（無痕模式或空間不足） */
  }
}

const isString = (v: unknown): v is string => typeof v === 'string' && v !== '';

function isMember(v: unknown): v is StoredMember {
  const o = v as Partial<StoredMember> | null;
  return typeof o === 'object' && o !== null && isString(o.token) && isString(o.roomCode) && isString(o.memberId);
}

function isTeacher(v: unknown): v is StoredTeacher {
  const o = v as Partial<StoredTeacher> | null;
  return typeof o === 'object' && o !== null && isString(o.token);
}

/** JSON 壞掉 → 清除並回傳 null */
export function loadMember(): StoredMember | null {
  return load('local', MEMBER_KEY, isMember);
}
export function saveMember(v: StoredMember): void {
  save('local', MEMBER_KEY, { token: v.token, roomCode: v.roomCode, memberId: v.memberId });
}
export function clearMember(): void {
  remove('local', MEMBER_KEY);
}
export function loadTeacher(): StoredTeacher | null {
  return load('session', TEACHER_KEY, isTeacher);
}
export function saveTeacher(v: StoredTeacher): void {
  save('session', TEACHER_KEY, { token: v.token });
}
export function clearTeacher(): void {
  remove('session', TEACHER_KEY);
}
