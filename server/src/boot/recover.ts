import type { SessionService } from '../services/sessionService.js';

/** 啟動時恢復持久化的公平視窗。 */
export function recoverSession(service: SessionService): void {
  service.recover();
}

export const recover = recoverSession;
