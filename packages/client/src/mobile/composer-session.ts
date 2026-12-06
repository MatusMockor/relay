import { primaryAccountOf } from '../rules/accounts';
import { entriesOf, mergeEntries, parseRecipients, validAddresses } from '../rules/address-parsing';
import { messageProblem } from '../rules/message-problem';
import { type ComposeRecipients, hasRecipient, invalidEntry } from '../rules/recipients';
import { buildReplyDraft } from '../rules/reply-draft';
import type { AccountId, Address, DraftContent, MailAccount, ThreadDetail } from '@relay/shared';

interface ComposerValues {
  readonly content: DraftContent;
  readonly recipientText: string;
}

export interface ComposerSession extends ComposerValues {
  readonly initial: ComposerValues;
}

export interface ComposerProblem {
  readonly field: 'recipients' | 'subject';
  readonly message: string;
}

const sessionOf = (content: DraftContent): ComposerSession => ({
  content,
  recipientText: '',
  initial: { content, recipientText: '' },
});

export const senderIn = (
  accounts: readonly MailAccount[],
  accountId: AccountId,
): MailAccount | null => accounts.find(({ id }) => id === accountId) ?? primaryAccountOf(accounts);

export const newMailSession = (account: MailAccount): ComposerSession =>
  sessionOf({
    accountId: account.id,
    to: [],
    cc: [],
    bcc: [],
    subject: '',
    body: '',
    inReplyToThreadId: null,
    inReplyToMessageId: null,
    attachments: [],
  });

export const replySession = (
  detail: ThreadDetail,
  accounts: readonly MailAccount[],
): ComposerSession => {
  const { accountId } = detail.thread;
  const account = senderIn(accounts, accountId);
  if (account === null) {
    throw new Error('Nie je účet, z ktorého sa dá odpovedať');
  }
  return sessionOf({ ...buildReplyDraft(detail, '', account, accounts), accountId });
};

export const isReply = ({ content }: ComposerSession): boolean =>
  content.inReplyToThreadId !== null;

const sameAddresses = (a: readonly Address[], b: readonly Address[]): boolean =>
  a.length === b.length &&
  a.every(({ name, email }, index) => name === b[index]?.name && email === b[index].email);

export const isChanged = ({ content, recipientText, initial }: ComposerSession): boolean =>
  recipientText.trim() !== initial.recipientText.trim() ||
  content.accountId !== initial.content.accountId ||
  content.subject !== initial.content.subject ||
  content.body !== initial.content.body ||
  !sameAddresses(content.to, initial.content.to);

const recipientsOf = ({ content, recipientText }: ComposerValues): ComposeRecipients => ({
  to: mergeEntries(entriesOf(content.to), parseRecipients(recipientText)),
  cc: entriesOf(content.cc),
  bcc: entriesOf(content.bcc),
});

export const hasSameRecipients = (a: ComposerValues, b: ComposerValues): boolean => {
  const addresses = [a, b].map((values) => recipientsOf(values).to.map(({ address }) => address));
  return sameAddresses(addresses[0] ?? [], addresses[1] ?? []);
};

export const problemOf = (session: ComposerSession): ComposerProblem | null => {
  const recipients = recipientsOf(session);
  const message = messageProblem({ recipients, subject: session.content.subject });
  if (message === null) {
    return null;
  }
  const wrongRecipients = invalidEntry(recipients) !== undefined || !hasRecipient(recipients);
  return { field: wrongRecipients ? 'recipients' : 'subject', message };
};

export const outgoingDraft = (session: ComposerSession): DraftContent => ({
  ...session.content,
  to: validAddresses(recipientsOf(session).to),
  subject: session.content.subject.trim(),
  body: isReply(session) ? session.content.body.trim() : session.content.body,
});
