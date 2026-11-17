// TECH_SPEC §7.1
export interface Clock { now(): number; }                       // 毫秒

export const systemClock: Clock = {
  now: () => Date.now(),
};
