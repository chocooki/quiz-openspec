import { describe, expect, it } from 'vitest';
import { seedRunning } from './seed.js';

describe('seedRunning', () => {
  it('UT-SVC-SUB-01 建立預設 fixture、組別、成員與 speed RUNNING 活動', async () => {
    const seeded = await seedRunning();
    expect(seeded.session.phase).toBe('RUNNING');
    expect(seeded.session.fairnessMode).toBe('speed');
    expect(seeded.session.teamCount).toBe(2);
    expect(seeded.teams).toHaveLength(2);
    expect(seeded.members).toHaveLength(2);
    expect(seeded.repo.listQuestions(seeded.sessionId)).not.toHaveLength(0);
  });
});
