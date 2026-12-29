import type { T3Session } from '../contract';

const DAY_MS = 24 * 60 * 60 * 1000;
const WARN_DAYS_AHEAD = 5;

export type T3SessionStatus =
  | { state: 'missing' }
  | { state: 'expired'; expiresAt: string }
  | { state: 'expiring'; expiresAt: string; daysLeft: number }
  | { state: 'active'; expiresAt: string; daysLeft: number };

export const describeSession = (session: T3Session | null, now: Date): T3SessionStatus => {
  if (session === null) {
    return { state: 'missing' };
  }
  const { expiresAt } = session;
  const remaining = Date.parse(expiresAt) - now.getTime();
  if (!(remaining > 0)) {
    return { state: 'expired', expiresAt };
  }
  const daysLeft = Math.floor(remaining / DAY_MS);
  if (remaining <= WARN_DAYS_AHEAD * DAY_MS) {
    return { state: 'expiring', expiresAt, daysLeft };
  }
  return { state: 'active', expiresAt, daysLeft };
};
