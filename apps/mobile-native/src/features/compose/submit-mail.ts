import { actionStartsOf, type OutgoingMail } from '@relay/client/mobile';
import { queryKeys, repliedThread } from '@relay/client/react';
import { type MailAccount, messageIdHeaderFor } from '@relay/shared';
import { rootNavigation } from '../../navigation/root-navigation';
import { closeComposedMail } from './composer-navigation';
import { type OpenComposer, useComposerSessions } from './composer-sessions';
import type { JournaledSend } from './journaled-send';
import { randomHexId, warnsOf } from './journal-mail';
import { queueAttempt } from './queue-attempt';
import {
  firstEntryOf,
  resendOf,
  type SendAttempt,
  type SendContext,
  subjectOfMail,
} from './send-attempt';
import { PREPARE_FAILED, SENDER_GONE } from './send-texts';

const senderOf = async (
  { client, queryClient }: SendContext,
  { session }: OpenComposer,
): Promise<MailAccount | null> => {
  const accounts = await queryClient.fetchQuery({
    queryKey: queryKeys.accounts(),
    queryFn: () => client.listAccounts(),
    staleTime: 0,
  });
  return accounts.find(({ id }) => id === session.content.accountId) ?? null;
};

interface PreparedAttempt {
  readonly attempt: SendAttempt;
  readonly earlier: JournaledSend | null;
}

const attemptOf = async (
  context: SendContext,
  composer: OpenComposer,
  sender: MailAccount,
): Promise<PreparedAttempt> => {
  const { client, queryClient, services } = context;
  const { journal, random } = services.sends;
  const mail: OutgoingMail = { session: composer.session, thread: composer.thread };
  const threadId = composer.session.content.inReplyToThreadId;
  const earlier = composer.journalId === null ? null : await journal.read(composer.journalId);
  const attempt: SendAttempt = {
    id: composer.journalId ?? randomHexId(random),
    mail,
    subject: subjectOfMail(mail),
    messageIdHeader: messageIdHeaderFor(sender.email, random),
    replied: threadId === null ? null : repliedThread(queryClient, client, threadId),
    warn: earlier !== null && warnsOf(earlier),
  };
  return { attempt, earlier };
};

const prepare = async (
  context: SendContext,
  composer: OpenComposer,
): Promise<SendAttempt | 'sender-gone'> => {
  const sender = await senderOf(context, composer);
  if (sender === null) {
    return 'sender-gone';
  }
  const { attempt, earlier } = await attemptOf(context, composer, sender);
  const { journal } = context.services.sends;
  if (earlier === null) {
    await journal.write(firstEntryOf(attempt));
    return attempt;
  }
  await journal.resend(attempt.id, resendOf(attempt));
  return attempt;
};

const markActionsInGap = async (context: SendContext, attempt: SendAttempt): Promise<void> => {
  const { replied } = attempt;
  if (replied === null || actionStartsOf(context.client, replied.id) === replied.actionStarts) {
    return;
  }
  await context.services.sends.journal.markActed(replied.id);
};

const refuse = (sessionId: string, notice: string): void => {
  useComposerSessions.getState().setNotice(sessionId, notice);
};

export const submitMail = async (
  context: SendContext,
  sessionId: string,
  composer: OpenComposer,
): Promise<boolean> => {
  const { sends } = context.services;
  const prepared = await prepare(context, composer).catch((error: unknown) => {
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
  await markActionsInGap(context, prepared).catch((error: unknown) => {
    sends.log(`Actions during the send of ${prepared.id} could not be marked: ${String(error)}`);
  });
  sends.active.add(prepared.id);
  closeComposedMail(rootNavigation, prepared.mail);
  queueAttempt(context, prepared);
  return true;
};
