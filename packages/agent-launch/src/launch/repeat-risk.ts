import { createHash } from 'node:crypto';
import type { LaunchRecord, LaunchRepeatRisk, T3Session } from '../contract';

export const signInKeyOf = ({ accessToken }: T3Session): string =>
  createHash('sha256').update(accessToken).digest('hex');

export const repeatRiskOf = (
  { choice, signInKey }: LaunchRecord,
  session: T3Session,
): LaunchRepeatRisk => {
  if (signInKey !== signInKeyOf(session)) {
    return 'new-sign-in';
  }
  return choice.environmentId === session.environmentId ? 'none' : 'linked-machine';
};
