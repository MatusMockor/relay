import type { T3SessionService, T3SessionStatus } from '@relay/agent-launch';
import { type CheckResult, type DoctorCheck, failed, passed, warned } from './doctor-check';

const SIGN_IN = 'Spusti: agent-bridge t3-sign-in';

const describe = (status: T3SessionStatus): CheckResult => {
  if (status.state === 'missing') {
    return failed(`chýba. ${SIGN_IN}`);
  }
  if (status.state === 'address-changed') {
    return failed(`nie je vydané pre adresu v T3_MCP_URL. ${SIGN_IN}`);
  }
  const until = status.expiresAt.slice(0, 10);
  if (status.state === 'expired') {
    return failed(`vypršalo ${until}. ${SIGN_IN}`);
  }
  if (status.state === 'expiring') {
    return warned(`čoskoro vyprší (${until}). ${SIGN_IN}`);
  }
  return passed(`platí do ${until}`);
};

export const t3SessionCheck = (sessions: T3SessionService): DoctorCheck => ({
  name: 'Prihlásenie do T3 Code',
  run: async () => describe(await sessions.status()),
});
