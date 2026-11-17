import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@quiz/shared';
import type { IdGen } from '../../src/ports/ids.js';

// TEST_SPEC §3：可預期的 ID 產生器
export class SeqIdGen implements IdGen {
  private n = 0;
  private roomIndex = ROOM_CODE_ALPHABET.indexOf('2'); // 預設依序 'AAAAA2','AAAAA3',…
  private readonly roomCodes: string[];

  constructor(roomCodes?: string[]) {
    this.roomCodes = [...(roomCodes ?? [])];
  }

  id(prefix: 'ses' | 'q' | 'slot' | 'team' | 'mem' | 'sub'): string {
    return `${prefix}_${++this.n}`;
  }

  token(): string {
    return `tok_${++this.n}`;
  }

  roomCode(): string {
    const given = this.roomCodes.shift();
    if (given !== undefined) return given;
    let v = this.roomIndex++;
    let code = '';
    const base = ROOM_CODE_ALPHABET.length;
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      code = ROOM_CODE_ALPHABET[v % base] + code;
      v = Math.floor(v / base);
    }
    return code;
  }
}
