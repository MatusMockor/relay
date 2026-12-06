import type { DraftContent, SendResponse, ThreadId } from '@relay/shared';
import { outgoingDraft } from '../../mobile/composer-session';
import type { OutgoingMail } from '../../mobile/outgoing-mail';
import { MailClientError } from '../errors';
import type { MailClient } from '../MailClient';

export type DeliveryOutcome =
  | {
      readonly kind: 'sent';
      readonly messageIdHeader: string;
      readonly threadId: ThreadId | null;
    }
  | { readonly kind: 'rejected'; readonly error: unknown }
  | { readonly kind: 'uncertain'; readonly error: unknown };

export interface SendIdentity {
  readonly messageIdHeader: string;
}

const isUncertain = (error: unknown): boolean => {
  if (!(error instanceof MailClientError)) {
    return true;
  }
  return 'delivery' in error && error.delivery === 'uncertain';
};

const checkSender = async (client: MailClient, draft: DraftContent): Promise<void> => {
  const accounts = await client.listAccounts();
  if (!accounts.some(({ id }) => id === draft.accountId)) {
    throw new Error('Účet odosielateľa už neexistuje');
  }
};

const sentOutcome = (response: SendResponse, identity: SendIdentity | null): DeliveryOutcome => {
  if (response.status !== 'sent') {
    return { kind: 'rejected', error: new Error('Mail sa neodoslal') };
  }
  return {
    kind: 'sent',
    messageIdHeader: response.messageIdHeader ?? identity?.messageIdHeader ?? '',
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
    return sentOutcome(await client.send({ source: 'inline', draft }), identity);
  } catch (error) {
    return { kind: isUncertain(error) ? 'uncertain' : 'rejected', error };
  }
};
