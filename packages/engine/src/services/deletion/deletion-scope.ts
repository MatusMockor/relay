import {
  type MailAccount,
  type Mailbox,
  type Message,
  PENDING_UID,
  type ThreadSummary,
  type UserId,
  type ThreadId,
} from '@relay/shared/domain';
import { ConflictError, NotFoundError, ValidationError } from '../../errors';
import type { Repositories } from '../../ports/repositories';
import { labelsMessages } from '../shared/mail-copies';
import { NOT_HELD, SYNCING } from './deletion-copy';

export type ScopeRepositories = Pick<
  Repositories,
  'threads' | 'accounts' | 'messages' | 'mailboxes' | 'pendingWork'
>;

export interface DeletionScope {
  readonly userId: UserId;
  readonly thread: ThreadSummary;
  readonly account: MailAccount;
  readonly gmail: boolean;
  readonly messages: readonly Message[];
  readonly aliases: readonly Message[];
  readonly mailboxes: readonly Mailbox[];
}

const HELD_STATES = new Set(['trash', 'spam']);

const aliasesOf = async (
  repositories: ScopeRepositories,
  account: MailAccount,
  messages: readonly Message[],
): Promise<Message[]> => {
  const emailIds = new Set(messages.flatMap((message) => message.emailId ?? []));
  const found = new Map(messages.map((message) => [message.id, message]));
  for (const emailId of emailIds) {
    for (const alias of await repositories.messages.findByEmailId(account.id, emailId)) {
      found.set(alias.id, alias);
    }
  }
  return [...found.values()];
};

const assertSettled = async (
  repositories: ScopeRepositories,
  account: MailAccount,
  aliases: readonly Message[],
): Promise<void> => {
  const ids = new Set<string>(aliases.map((message) => message.id));
  const ops = await repositories.pendingWork.list(account.id, 'provider-op');
  const pendingOp = ops.some((op) => ids.has(op.payload.messageId));
  const pendingUid = aliases.some((message) =>
    message.placements.some((placement) => placement.uid === PENDING_UID),
  );
  if (pendingOp || pendingUid) {
    throw new ConflictError(SYNCING);
  }
};

export const loadDeletionScope = async (
  repositories: ScopeRepositories,
  userId: UserId,
  threadId: ThreadId,
): Promise<DeletionScope> => {
  const thread = await repositories.threads.findById(userId, threadId);
  if (thread === null) {
    throw new NotFoundError('Thread', threadId);
  }
  if (!HELD_STATES.has(thread.state)) {
    throw new ValidationError(NOT_HELD);
  }
  const account = await repositories.accounts.findById(userId, thread.accountId);
  if (account === null) {
    throw new NotFoundError('Account', thread.accountId);
  }
  const messages = await repositories.messages.listByThread(userId, threadId);
  const gmail = labelsMessages(account);
  const aliases = gmail ? await aliasesOf(repositories, account, messages) : messages;
  await assertSettled(repositories, account, aliases);
  const mailboxes = await repositories.mailboxes.listForSync(account.id);
  return { userId, thread, account, gmail, messages, aliases, mailboxes };
};
