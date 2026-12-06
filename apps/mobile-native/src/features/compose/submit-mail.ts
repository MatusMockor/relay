import { type ComposerSession, isChanged } from '@relay/client/mobile';
import { rootNavigation } from '../../navigation/root-navigation';
import { closeComposedMail, isComposerOnTop } from './composer-navigation';
import { type OpenComposer, useComposerSessions } from './composer-sessions';
import { type PreparedAttempt, prepareAttempt } from './prepare-attempt';
import { queueAttempt } from './queue-attempt';
import type { SendContext } from './send-attempt';
import { PREPARE_FAILED, SENDER_GONE } from './send-texts';
import { dropAttempt, keepEditing } from './withdraw-attempt';

const refuse = (sessionId: string, notice: string): void => {
  useComposerSessions.getState().setNotice(sessionId, notice);
};

const isDiscarded = (current: OpenComposer | undefined): current is undefined =>
  current === undefined || current.phase === 'discarded';

const editedSince = (current: ComposerSession, sent: ComposerSession): boolean =>
  isChanged({ ...current, initial: { content: sent.content, recipientText: sent.recipientText } });

const hand = async (
  context: SendContext,
  sessionId: string,
  composer: OpenComposer,
  prepared: PreparedAttempt,
): Promise<boolean> => {
  const { sends } = context.services;
  const current = useComposerSessions.getState().sessions[sessionId];
  if (isDiscarded(current)) {
    await dropAttempt(sends, prepared);
    return true;
  }
  if (
    editedSince(current.session, composer.session) ||
    !isComposerOnTop(rootNavigation, sessionId)
  ) {
    await keepEditing(sends, prepared, current);
    return false;
  }
  closeComposedMail(rootNavigation, prepared.attempt.mail);
  queueAttempt(context, prepared.attempt);
  return true;
};

export const submitMail = async (
  context: SendContext,
  sessionId: string,
  composer: OpenComposer,
): Promise<boolean> => {
  const { sends } = context.services;
  const prepared = await prepareAttempt(context, composer).catch((error: unknown) => {
    sends.log(`The mail could not be prepared for sending: ${String(error)}`);
    return null;
  });
  if (prepared === null) {
    refuse(sessionId, PREPARE_FAILED);
    return false;
  }
  if (prepared === 'sender-gone') {
    refuse(sessionId, SENDER_GONE);
    return false;
  }
  return hand(context, sessionId, composer, prepared);
};
