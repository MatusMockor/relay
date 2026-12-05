import type { EffectGates, PlacedKind, PlacementMatch } from '../../model/placement-ingest';
import { acceptsInvites } from '../calendar/invite-queue';
import type { IngestTarget } from './ingest-target';
import { acceptsJiraEvents } from './jira-event-roles';

export const NO_EFFECTS: EffectGates = { jira: false, invite: false };
export const FULL_EFFECTS: EffectGates = { jira: true, invite: true };

export const effectClaims = (target: IngestTarget, supply: EffectGates): EffectGates => {
  if (target.history === true) {
    return NO_EFFECTS;
  }
  const { role } = target.mailbox;
  return {
    jira: supply.jira && acceptsJiraEvents(role),
    invite: supply.invite && acceptsInvites(role),
  };
};

export const arrivesIn = (target: IngestTarget, kind: PlacedKind): boolean =>
  target.history !== true && target.mailbox.role === 'inbox' && kind === 'attached';

const opensEffects = (target: IngestTarget, gates: EffectGates): boolean => {
  const claims = effectClaims(target, FULL_EFFECTS);
  return (claims.jira && !gates.jira) || (claims.invite && !gates.invite);
};

export const needsParse = (target: IngestTarget, match: PlacementMatch): boolean =>
  opensEffects(target, match.gates) || arrivesIn(target, match.kind);
