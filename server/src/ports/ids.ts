import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@quiz/shared';

// TECH_SPEC §7.1
export interface IdGen {
  id(prefix: 'ses' | 'q' | 'slot' | 'team' | 'mem' | 'sub'): string;
  token(): string;
  roomCode(): string;
}

export const cryptoIdGen: IdGen = {
  id: (prefix) => `${prefix}_${randomUUID()}`,
  token: () => randomBytes(32).toString('hex'),
  roomCode: () => {
    let code = '';
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
    }
    return code;
  },
};
