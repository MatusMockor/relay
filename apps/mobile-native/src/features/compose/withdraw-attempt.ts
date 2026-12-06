import { type OpenComposer, useComposerSessions } from './composer-sessions';
import type { ReopenBasis } from './journaled-send';
import { draftEditOf } from './journal-mail';
import type { PreparedAttempt } from './prepare-attempt';
import type { SendServices } from './send-services';

const pendingOf = ({ attempt }: PreparedAttempt) => ({
  messageIdHeader: attempt.messageIdHeader,
  state: 'pending' as const,
});

export const dropAttempt = async (
  sends: SendServices,
  prepared: PreparedAttempt,
): Promise<void> => {
  const { id } = prepared.attempt;
  await sends.journal.removeIf(id, pendingOf(prepared)).catch((error: unknown) => {
    sends.log(`The discarded send ${id} could not be removed: ${String(error)}`);
  });
  sends.active.delete(id);
};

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
  await sends.journal.transitionIf(id, pendingOf(prepared), 'reopened').catch((error: unknown) => {
    sends.log(`The send ${id} could not go back to its composer: ${String(error)}`);
  });
  sends.active.delete(id);
  const basis: ReopenBasis = {
    messageIdHeader: prepared.attempt.messageIdHeader,
    states: ['reopened'],
  };
  useComposerSessions.getState().setBasis(sessionId, basis);
  sends.drafts.save(id, draftEditOf(current.session), basis);
};
