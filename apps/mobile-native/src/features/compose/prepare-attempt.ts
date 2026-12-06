import type { OutgoingMail } from '@relay/client/mobile';
import { queryKeys, repliedThread } from '@relay/client/react';
import { type MailAccount, messageIdHeaderFor } from '@relay/shared';
import type { OpenComposer } from './composer-sessions';
import type { JournaledSend, ReopenBasis } from './journaled-send';
import { randomHexId, warnsOf } from './journal-mail';
import {
  firstEntryOf,
  resendOf,
  type SendAttempt,
  type SendContext,
  subjectOfMail,
} from './send-attempt';
import type { SendServices } from './send-services';

export interface PreparedAttempt {
  readonly attempt: SendAttempt;
  readonly earlier: JournaledSend | null;
}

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

const attemptOf = async (
  context: SendContext,
  composer: OpenComposer,
  sender: MailAccount,
): Promise<PreparedAttempt> => {
  const { client, queryClient, services } = context;
  const { random } = services.sends;
  const mail: OutgoingMail = { session: composer.session, thread: composer.thread };
  const threadId = composer.session.content.inReplyToThreadId;
  const earlier = await earlierOf(services.sends, composer);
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

const earlierOf = async (
  { journal }: SendServices,
  { journalId, basis }: OpenComposer,
): Promise<JournaledSend | null> => {
  if (journalId === null) {
    return null;
  }
  const earlier = await journal.read(journalId);
  if (earlier === null || basis === null) {
    throw new Error(`The send ${journalId} left the journal, so its composer is not sent again`);
  }
  return earlier;
};

const journalAttempt = async (
  { journal }: SendServices,
  { attempt, earlier }: PreparedAttempt,
  basis: ReopenBasis | null,
): Promise<void> => {
  if (earlier === null || basis === null) {
    await journal.write(firstEntryOf(attempt));
    return;
  }
  await journal.resend(attempt.id, resendOf(attempt), basis);
};

export const prepareAttempt = async (
  context: SendContext,
  composer: OpenComposer,
): Promise<PreparedAttempt | 'sender-gone'> => {
  const sender = await senderOf(context, composer);
  if (sender === null) {
    return 'sender-gone';
  }
  const prepared = await attemptOf(context, composer, sender);
  const { sends } = context.services;
  sends.active.add(prepared.attempt.id);
  await journalAttempt(sends, prepared, composer.basis).catch((error: unknown) => {
    sends.active.delete(prepared.attempt.id);
    throw error;
  });
  return prepared;
};
