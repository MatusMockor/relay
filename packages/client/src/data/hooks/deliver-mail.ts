import type { DraftContent, SendBody, SendResponse, ThreadId } from '@relay/shared';
import { outgoingDraft } from '../../mobile/composer-session';
import type { OutgoingMail } from '../../mobile/outgoing-mail';
import { MailClientError, UserFacingError } from '../errors';
import type { MailClient } from '../MailClient';

export type DeliveryOutcome =
  | {
      readonly kind: 'sent';
      readonly messageIdHeader: string | null;
      readonly threadId: ThreadId | null;
    }
  | { readonly kind: 'rejected'; readonly error: unknown }
  | { readonly kind: 'uncertain'; readonly error: unknown };

export interface SendIdentity {
  readonly messageIdHeader: string;
}

const isUncertain = (error: unknown): boolean =>
  !(error instanceof MailClientError) || error.delivery === 'uncertain';

const nonEmpty = (header: string | null): string | null =>
  header === null || header.trim() === '' ? null : header;

const checkSender = async (client: MailClient, draft: DraftContent): Promise<void> => {
  const accounts = await client.listAccounts();
  if (!accounts.some(({ id }) => id === draft.accountId)) {
    throw new UserFacingError('Účet odosielateľa už neexistuje');
  }
};

const sendBodyOf = (draft: DraftContent, identity: SendIdentity | null): SendBody => {
  if (identity === null) {
    return { source: 'inline', draft };
  }
  return { source: 'inline', draft, messageIdHeader: identity.messageIdHeader };
};

const sentOutcome = (
  response: SendResponse,
  draft: DraftContent,
  identity: SendIdentity | null,
): DeliveryOutcome => {
  const chosen = identity?.messageIdHeader ?? null;
  if (response.status !== 'sent') {
    return { kind: 'sent', messageIdHeader: chosen, threadId: draft.inReplyToThreadId };
  }
  return {
    kind: 'sent',
    messageIdHeader: nonEmpty(response.messageIdHeader) ?? chosen,
    threadId: response.threadId,
  };
};

export const deliverMail = async (
  client: MailClient,
  mail: OutgoingMail,
  identity: SendIdentity | null,
): Promise<DeliveryOutcome> => {
  const draft = outgoingDraft(mail.session);
  try {
    await checkSender(client, draft);
  } catch (error) {
    return { kind: 'rejected', error };
  }
  try {
    return sentOutcome(await client.send(sendBodyOf(draft, identity)), draft, identity);
  } catch (error) {
    return { kind: isUncertain(error) ? 'uncertain' : 'rejected', error };
  }
};
