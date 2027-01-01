import type { MailClient } from '@relay/client';
import {
  hasMessageBody,
  isBodyLocal,
  type LauncherMailMessage,
  type LauncherMailSource,
  type Message,
  type MessageBodyResult,
  type MessageId,
  type ThreadId,
} from '@relay/shared';
import { latestReceived } from '../../rule-from-mail/latest-received';

export type MailBodyLoader = (messageId: MessageId) => Promise<MessageBodyResult>;

export const MAIL_BODY_WAIT_MS = 10_000;

interface MailBody {
  readonly textBody: string | null;
  readonly htmlBody: string | null;
}

const afterWait = (waitMs: number): Promise<null> =>
  new Promise((resolve) => {
    setTimeout(() => {
      resolve(null);
    }, waitMs);
  });

const bodyOf = async (message: Message, load: MailBodyLoader): Promise<MailBody | null> => {
  if (isBodyLocal(message)) {
    return message;
  }
  const loading = load(message.id).catch(() => null);
  const result = await Promise.race([loading, afterWait(MAIL_BODY_WAIT_MS)]);
  return result !== null && hasMessageBody(result) ? result : null;
};

const toLauncherMessage = async (
  message: Message,
  load: MailBodyLoader,
): Promise<LauncherMailMessage> => {
  const body = await bodyOf(message, load);
  const textBody = body?.textBody ?? null;
  return {
    id: message.id,
    from: message.from,
    date: message.date,
    snippet: message.snippet,
    textBody,
    htmlBody: textBody === null ? (body?.htmlBody ?? null) : null,
    complete: body !== null,
    attachments: message.attachments,
  };
};

export const loadMailSource = async (
  client: MailClient,
  load: MailBodyLoader,
  threadId: ThreadId,
): Promise<LauncherMailSource> => {
  const [{ thread, messages }, accounts] = await Promise.all([
    client.getThread(threadId),
    client.listAccounts(),
  ]);
  const received = latestReceived(
    messages,
    accounts.map(({ email }) => email),
  );
  return {
    kind: 'mail',
    accountId: thread.accountId,
    threadId,
    subject: thread.subject,
    sender: received?.from ?? null,
    messages: await Promise.all(messages.map((message) => toLauncherMessage(message, load))),
  };
};
