import { timingSafeEqual } from 'node:crypto';
import { AppError } from '@quiz/shared';
import type { IdGen } from '../ports/ids.js';

// TECH_SPEC §7.10：teacher token 只存在記憶體
export class AuthService {
  private readonly tokens = new Set<string>();
  private readonly password: Buffer;

  constructor(password: string, private readonly ids: IdGen) {
    this.password = Buffer.from(password, 'utf8');
  }

  /** 錯 → UNAUTHORIZED；對 → 新 teacher token（存記憶體 Set） */
  login(password: string): string {
    const given = Buffer.from(typeof password === 'string' ? password : '', 'utf8');
    // 長度不同時直接失敗（timingSafeEqual 要求等長）
    if (given.length !== this.password.length || !timingSafeEqual(given, this.password)) {
      throw new AppError('UNAUTHORIZED');
    }
    const token = this.ids.token();
    this.tokens.add(token);
    return token;
  }

  /** 無效 → UNAUTHORIZED */
  verifyTeacher(token: string | undefined): void {
    if (!this.isTeacher(token)) throw new AppError('UNAUTHORIZED');
  }

  /** Socket 驗證時判斷 token 是否為 teacher token（design D12 擴充） */
  isTeacher(token: string | undefined): boolean {
    return typeof token === 'string' && this.tokens.has(token);
  }
}
