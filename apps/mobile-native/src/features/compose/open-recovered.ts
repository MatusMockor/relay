import type { OutgoingMail } from '@relay/client/mobile';
import type { MailAccount } from '@relay/shared';
import type { JournaledSend } from './journaled-send';
import { reopenInComposer, targetOfEntry } from './reopen-in-composer';
import type { SendContext } from './send-attempt';

const withSender = (mail: OutgoingMail, accounts: readonly MailAccount[]): OutgoingMail => {
  const { session } = mail;
  const primary = accounts.find(({ isPrimary }) => isPrimary) ?? accounts[0];
  if (primary === undefined || accounts.some(({ id }) => id === session.content.accountId)) {
    return mail;
  }
  const content = { ...session.content, accountId: primary.id };
  return { ...mail, session: { ...session, content } };
};

const markUncertain = async (context: SendContext, entry: JournaledSend): Promise<void> => {
  const { journal, log } = context.services.sends;
  if (entry.state === 'uncertain') {
    return;
  }
  const attempt = { messageIdHeader: entry.messageIdHeader, state: entry.state };
  await journal.transitionIf(entry.id, attempt, 'uncertain').catch((error: unknown) => {
    log(`The unchecked send ${entry.id} could not be marked uncertain: ${String(error)}`);
  });
};

export const openRecovered = async (
  context: SendContext,
  entry: JournaledSend,
  unchecked: boolean,
): Promise<void> => {
  const { sends } = context.services;
  if (unchecked) {
    await markUncertain(context, entry);
  }
  const current = (await sends.journal.read(entry.id).catch(() => null)) ?? entry;
  const accounts = await context.client.listAccounts().catch((): MailAccount[] => []);
  const target = targetOfEntry(current);
  await reopenInComposer(sends, { ...target, mail: withSender(target.mail, accounts) });
};
