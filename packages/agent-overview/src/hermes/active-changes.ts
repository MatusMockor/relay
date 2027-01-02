import type { HermesActiveSession, HermesListedSession } from './hermes-schemas';

const isFinished = (
  { id, status, message_count: count }: HermesActiveSession,
  before: ReadonlyMap<string, HermesActiveSession>,
): boolean => {
  const known = before.get(id);
  return status === 'idle' && (known?.status !== 'idle' || known.message_count !== count);
};

export const needsNewListing = (
  before: readonly HermesActiveSession[],
  active: readonly HermesActiveSession[],
  listed: readonly HermesListedSession[],
): boolean => {
  const known = new Map(before.map((session) => [session.id, session]));
  const ids = new Set(active.map(({ id }) => id));
  return (
    before.some(({ id }) => !ids.has(id)) ||
    listed.some(({ id, running }) => running === true && !ids.has(id)) ||
    active.some((session) => isFinished(session, known))
  );
};
