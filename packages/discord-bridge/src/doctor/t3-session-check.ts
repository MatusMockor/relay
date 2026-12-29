import type { T3SessionService, T3SessionStatus } from '@relay/agent-launch';
import { type DoctorAdvice, TERMINAL_ADVICE } from './doctor-advice';
import { type CheckResult, type DoctorCheck, failed, passed, warned } from './doctor-check';

const describe = (
  status: T3SessionStatus,
  { signIn, signedAddress }: DoctorAdvice,
): CheckResult => {
  if (status.state === 'missing') {
    return failed(`chýba. ${signIn}`);
  }
  if (status.state === 'address-changed') {
    return failed(`nie je vydané pre ${signedAddress}. ${signIn}`);
  }
  const until = status.expiresAt.slice(0, 10);
  if (status.state === 'expired') {
    return failed(`vypršalo ${until}. ${signIn}`);
  }
  if (status.state === 'expiring') {
    return warned(`čoskoro vyprší (${until}). ${signIn}`);
  }
  return passed(`platí do ${until}`);
};

export const t3SessionCheck = (
  sessions: T3SessionService,
  advice: DoctorAdvice = TERMINAL_ADVICE,
): DoctorCheck => ({
  name: 'Prihlásenie do T3 Code',
  run: async () => describe(await sessions.status(), advice),
});
