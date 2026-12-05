import { ProviderError } from '@relay/engine';
import type { ImapFlow, MessageStructureObject } from 'imapflow';
import { calendarTexts } from '../parser/calendar-part-rules';
import { SUMMARY_BYTES_PER_MESSAGE } from './budgeted-fetch';
import { calendarPartsAllowance, calendarSections } from './calendar-sections';
import type { ImapConnection } from './imap-connection';
import type { ReceiveCap } from './receive-cap-strategy';
import { decodeSection } from './section-decoding';

const readParts = async (
  client: ImapFlow,
  range: string,
  structure: MessageStructureObject,
  cap: ReceiveCap,
): Promise<string[] | null> => {
  const sections = calendarSections(structure);
  if (sections.length === 0) {
    return [];
  }
  const bodyParts = sections.map((section) => section.part);
  const fetched = await cap.run(client, calendarPartsAllowance(structure), () =>
    client.fetchOne(range, { bodyParts }, { uid: true }),
  );
  if (fetched === false) {
    return null;
  }
  const texts = sections.map((section) => {
    const raw = fetched.bodyParts?.get(section.part.toLowerCase());
    if (raw === undefined) {
      throw new ProviderError(`IMAP calendar section ${section.part} was not returned`);
    }
    return decodeSection(raw, section);
  });
  return calendarTexts(texts.filter((text) => text !== null));
};

export const fetchCalendarParts = (
  connection: ImapConnection,
  path: string,
  uid: number,
  cap: ReceiveCap,
): Promise<string[] | null> =>
  connection.withMailbox(
    path,
    { operation: 'fetch calendar parts', retryOnDisconnect: true },
    async (client, mailbox) => {
      if (mailbox.exists === 0) {
        return null;
      }
      const range = String(uid);
      const structure = await cap.run(client, SUMMARY_BYTES_PER_MESSAGE, () =>
        client.fetchOne(range, { bodyStructure: true }, { uid: true }),
      );
      if (structure === false || structure.uid !== uid || structure.bodyStructure === undefined) {
        return null;
      }
      return readParts(client, range, structure.bodyStructure, cap);
    },
  );
