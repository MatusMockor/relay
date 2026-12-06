import { type OpenComposer, useComposerSessions } from './composer-sessions';
import type { JournalState, ReopenBasis } from './journaled-send';
import { draftEditOf } from './journal-mail';
import type { PreparedAttempt } from './prepare-attempt';
import type { SendServices } from './send-services';
import { SAVE_FAILED } from './send-texts';

const attemptIn = ({ attempt }: PreparedAttempt, state: JournalState) => ({
  messageIdHeader: attempt.messageIdHeader,
  state,
});

const pendingOf = (prepared: PreparedAttempt) => attemptIn(prepared, 'pending');

const removeAttempt = async (
  sends: SendServices,
  prepared: PreparedAttempt,
  state: JournalState,
): Promise<void> => {
  const { id } = prepared.attempt;
  await sends.journal.removeIf(id, attemptIn(prepared, state)).catch((error: unknown) => {
    sends.log(`The discarded send ${id} could not be removed: ${String(error)}`);
  });
  sends.active.delete(id);
};

export const dropAttempt = (sends: SendServices, prepared: PreparedAttempt): Promise<void> =>
  removeAttempt(sends, prepared, 'pending');

const rollBack = (sends: SendServices, prepared: PreparedAttempt): Promise<boolean | null> => {
  const { id } = prepared.attempt;
  return sends.journal.transitionIf(id, pendingOf(prepared), 'reopened').catch((error: unknown) => {
    sends.log(`The send ${id} could not go back to its composer: ${String(error)}`);
    return null;
  });
};

const basisAfter = (prepared: PreparedAttempt, rolledBack: boolean | null): ReopenBasis => ({
  messageIdHeader: prepared.attempt.messageIdHeader,
  states: rolledBack === null ? ['pending'] : ['reopened'],
});

export const keepEditing = async (
  sends: SendServices,
  prepared: PreparedAttempt,
  sessionId: string,
  current: OpenComposer,
): Promise<void> => {
  const { id } = prepared.attempt;
  if (prepared.earlier === null) {
    await dropAttempt(sends, prepared);
    return;
  }
  const rolledBack = await rollBack(sends, prepared);
  sends.active.delete(id);
  const sessions = useComposerSessions.getState();
  const live = sessions.sessions[sessionId];
  if (live?.phase === 'discarded') {
    await removeAttempt(sends, prepared, rolledBack === true ? 'reopened' : 'pending');
    return;
  }
  const basis = basisAfter(prepared, rolledBack);
  sessions.setBasis(sessionId, basis);
  if (rolledBack === null) {
    sessions.setNotice(sessionId, SAVE_FAILED);
  }
  sends.drafts.save(id, draftEditOf((live ?? current).session), basis);
};
