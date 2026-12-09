import type { MailClient } from '@relay/client';
import type { OutgoingMail } from '@relay/client/mobile';
import {
  checkMailSender,
  type DeliveryOutcome,
  dispatchMail,
  type SendIdentity,
} from '@relay/client/react';

export const deliverMail = async (
  client: MailClient,
  mail: OutgoingMail,
  identity: SendIdentity | null,
): Promise<DeliveryOutcome> =>
  (await checkMailSender(client, mail)) ?? dispatchMail(client, mail, identity);
