import type { MailClient } from '@relay/client';
import type { DraftContent } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';
import { refreshMail } from '../mail/actions/refresh-mail';
import { archiveReplied, type RepliedThread } from './archive-replied';
import { outgoingDraft } from './composer-session';
import { recoverFailed } from './mail-recovery';
import type { OutgoingMail } from './outgoing-mail';

const sendFromExistingAccount = async (client: MailClient, draft: DraftContent): Promise<void> => {
  const accounts = await client.listAccounts();
  if (!accounts.some(({ id }) => id === draft.accountId)) {
    throw new Error('Účet odosielateľa už neexistuje');
  }
  await client.send({ source: 'inline', draft });
};

export const deliverMail = async (
  client: MailClient,
  queryClient: QueryClient,
  mail: OutgoingMail,
  replied: RepliedThread | null,
): Promise<void> => {
  const draft = outgoingDraft(mail.session);
  try {
    await sendFromExistingAccount(client, draft);
  } catch (error) {
    recoverFailed(mail, error);
    return;
  }
  if (replied !== null) {
    await archiveReplied(client, replied);
  }
  refreshMail(queryClient, draft.inReplyToThreadId);
};
