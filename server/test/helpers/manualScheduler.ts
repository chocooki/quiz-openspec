import type { Scheduler } from '../../src/ports/scheduler.js';
import type { FakeClock } from './fakeClock.js';

interface Job { key: string; at: number; order: number; fn: () => void }

// TEST_SPEC §3：依 (at 升冪, 排程先後) 觸發
export class ManualScheduler implements Scheduler {
  private jobs = new Map<string, Job>();
  private counter = 0;

  constructor(private readonly clock: FakeClock) {}

  schedule(key: string, at: number, fn: () => void): void {
    this.jobs.set(key, { key, at, fn, order: this.counter++ }); // 同 key 取代
  }
  cancel(key: string): void {
    this.jobs.delete(key);
  }
  cancelAll(): void {
    this.jobs.clear();
  }
  pending(): { key: string; at: number }[] {
    return this.sorted().map(({ key, at }) => ({ key, at }));
  }
  /** 依序把 clock 設為每個到期的 at 並執行，最後 clock = t */
  advanceTo(t: number): void {
    for (;;) {
      const next = this.sorted().find((j) => j.at <= t);
      if (!next) break;
      this.jobs.delete(next.key);
      if (next.at > this.clock.now()) this.clock.set(next.at);
      next.fn();
    }
    this.clock.set(t);
  }
  advance(ms: number): void {
    this.advanceTo(this.clock.now() + ms);
  }

  private sorted(): Job[] {
    return [...this.jobs.values()].sort((a, b) => a.at - b.at || a.order - b.order);
  }
}
