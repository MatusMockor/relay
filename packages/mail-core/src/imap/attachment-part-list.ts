import { ProviderError, type RemoteAttachmentParts } from '@relay/engine';
import type { MailboxObject } from 'imapflow';
import { firstMessageId } from '../parser/message-ids';
import { SUMMARY_BYTES_PER_MESSAGE } from './budgeted-fetch';
import type { ImapConnection } from './imap-connection';
import type { ReceiveCap } from './receive-cap-strategy';
import { attachmentParts } from './summary-structure';

export interface PartReadExpectation {
  readonly uidValidity: number;
}

export const sameUidValidity = (mailbox: MailboxObject, expected: PartReadExpectation): boolean =>
  mailbox.uidValidity === BigInt(expected.uidValidity);

const PARTS_QUERY = { uid: true, bodyStructure: true, envelope: true };

export const fetchAttachmentParts = (
  connection: ImapConnection,
  path: string,
  uid: number,
  expected: PartReadExpectation,
  cap: ReceiveCap,
): Promise<RemoteAttachmentParts | null> =>
  connection.withMailbox(
    path,
    { operation: 'fetch attachment parts', retryOnDisconnect: true },
    async (client, mailbox) => {
      if (!sameUidValidity(mailbox, expected) || mailbox.exists === 0) {
        return null;
      }
      const fetched = await cap.single(
        client,
        { uid, query: PARTS_QUERY },
        SUMMARY_BYTES_PER_MESSAGE,
      );
      if (fetched === null) {
        return null;
      }
      if (fetched.bodyStructure === undefined) {
        throw new ProviderError(`IMAP BODYSTRUCTURE of UID ${String(uid)} was not returned`);
      }
      return {
        messageIdHeader: firstMessageId(fetched.envelope?.messageId),
        parts: attachmentParts(fetched.bodyStructure),
      };
    },
  );
