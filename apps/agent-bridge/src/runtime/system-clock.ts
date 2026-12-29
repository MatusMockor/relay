import type { Clock } from '@relay/agent-launch';

export const systemClock: Clock = { now: () => new Date() };
