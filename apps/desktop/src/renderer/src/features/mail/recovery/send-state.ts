import type { MailClient } from '@relay/client';
import type { RecoveryCopy, SentLookup, ThreadId } from '@relay/shared';

export type SendState = 'sent' | 'not_sent' | 'unknown';

const STATES: Readonly<Record<SentLookup['status'], SendState>> = {
  sent: 'sent',
  not_found: 'not_sent',
  unknown: 'unknown',
};

const isInThread = async (
  client: MailClient,
  threadId: ThreadId | null,
  messageIdHeader: string,
): Promise<boolean> => {
  if (threadId === null) {
    return false;
  }
  return client.getThread(threadId).then(
    ({ messages }) => messages.some((message) => message.messageIdHeader === messageIdHeader),
    () => false,
  );
};

export const sendStateOf = async (
  client: MailClient,
  { content, stage, messageIdHeader }: RecoveryCopy,
): Promise<SendState> => {
  if (stage === 'writing') {
    return 'not_sent';
  }
  if (messageIdHeader === null) {
    return 'unknown';
  }
  const { accountId, inReplyToThreadId } = content;
  if (await isInThread(client, inReplyToThreadId, messageIdHeader)) {
    return 'sent';
  }
  return client.lookupSentMail({ accountId, messageIdHeader }).then(
    ({ status }) => STATES[status],
    () => 'unknown',
  );
};
