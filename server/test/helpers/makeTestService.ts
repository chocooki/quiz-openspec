import type { SheetSnapshot } from '@quiz/shared';
import { openDb } from '../../src/db/db.js';
import { createRepo, type Repo } from '../../src/db/repo.js';
import { SessionService } from '../../src/services/sessionService.js';
import { FakeClock } from './fakeClock.js';
import { loadSnapshot } from './fixtures.js';
import { InMemorySheetsGateway } from './inMemorySheets.js';
import { ManualScheduler } from './manualScheduler.js';
import { RecordingBroadcaster } from './recordingBroadcaster.js';
import { SeqIdGen } from './seqIdGen.js';

// TEST_SPEC §3：預設 snapshots = { 'fixture-template-a': A, 'fixture-template-b': B }。
export type ReturnTypeOfMakeTestService = {
  service: SessionService; repo: Repo; clock: FakeClock; scheduler: ManualScheduler;
  ids: SeqIdGen; gateway: InMemorySheetsGateway; broadcaster: RecordingBroadcaster;
};

export function makeTestService(opts?: { snapshots?: Record<string, SheetSnapshot>; roomCodes?: string[] }): ReturnTypeOfMakeTestService {
  const repo = createRepo(openDb(':memory:'));
  const clock = new FakeClock();
  const scheduler = new ManualScheduler(clock);
  const ids = new SeqIdGen(opts?.roomCodes);
  const gateway = new InMemorySheetsGateway(
    opts?.snapshots ?? {
      'fixture-template-a': loadSnapshot('template-a'),
      'fixture-template-b': loadSnapshot('template-b'),
    },
  );
  const broadcaster = new RecordingBroadcaster();
  const service = new SessionService({ repo, clock, scheduler, ids, sheets: gateway, broadcaster });
  return { service, repo, clock, scheduler, ids, gateway, broadcaster };
}
