import { ProviderError } from '@relay/engine';
import type { FetchMessageObject, ImapFlow, MessageStructureObject } from 'imapflow';
import { calendarTexts } from '../parser/calendar-part-rules';
import { SUMMARY_BYTES_PER_MESSAGE } from './budgeted-fetch';
import { requireSameUidValidity } from './fetch-batch';
import {
  type CalendarSection,
  calendarPartsAllowance,
  calendarSections,
} from './calendar-sections';
import type { ImapConnection } from './imap-connection';
import type { ReceiveCap } from './receive-cap-strategy';
import { decodeSection } from './section-decoding';

export interface CalendarReadExpectation {
  readonly uidValidity: number;
}

interface CalendarCompleteness {
  structureMissing(uid: number): string[] | null;
  partsMissing(sections: readonly CalendarSection[]): string[] | null;
  sectionMissing(section: CalendarSection): string | null;
}

const LENIENT: CalendarCompleteness = {
  structureMissing: () => null,
  partsMissing: () => null,
  sectionMissing: () => null,
};

const STRICT: CalendarCompleteness = {
  structureMissing: (uid) => {
    throw new ProviderError(`IMAP BODYSTRUCTURE of UID ${String(uid)} was not returned`);
  },
  partsMissing: (sections) => {
    const names = sections.map((section) => section.part).join(', ');
    throw new ProviderError(`IMAP calendar sections ${names} were not returned`);
  },
  sectionMissing: (section) => {
    throw new ProviderError(`IMAP calendar section ${section.part} was not returned`);
  },
};

interface CalendarRead {
  readonly client: ImapFlow;
  readonly uid: number;
  readonly cap: ReceiveCap;
  readonly completeness: CalendarCompleteness;
}

const sectionTexts = (
  fetched: FetchMessageObject,
  sections: readonly CalendarSection[],
  completeness: CalendarCompleteness,
): string[] => {
  const texts = sections.map((section) => {
    const raw = fetched.bodyParts?.get(section.part.toLowerCase());
    return raw === undefined ? completeness.sectionMissing(section) : decodeSection(raw, section);
  });
  return calendarTexts(texts.filter((text) => text !== null));
};

const readParts = async (
  read: CalendarRead,
  structure: MessageStructureObject,
): Promise<string[] | null> => {
  const sections = calendarSections(structure);
  if (sections.length === 0) {
    return [];
  }
  const query = { uid: true, bodyParts: sections.map((section) => section.part) };
  const allowance = calendarPartsAllowance(structure);
  const fetched = await read.cap.single(read.client, { uid: read.uid, query }, allowance);
  if (fetched === null) {
    return read.completeness.partsMissing(sections);
  }
  return sectionTexts(fetched, sections, read.completeness);
};

const readCalendar = async (read: CalendarRead): Promise<string[] | null> => {
  const query = { uid: true, bodyStructure: true };
  const structure = await read.cap.single(
    read.client,
    { uid: read.uid, query },
    SUMMARY_BYTES_PER_MESSAGE,
  );
  if (structure === null) {
    return null;
  }
  if (structure.bodyStructure === undefined) {
    return read.completeness.structureMissing(read.uid);
  }
  return readParts(read, structure.bodyStructure);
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
      return readCalendar({ client, uid, cap, completeness: LENIENT });
    },
  );

export const fetchCompleteCalendarParts = (
  connection: ImapConnection,
  path: string,
  uid: number,
  cap: ReceiveCap,
  expected: CalendarReadExpectation,
): Promise<string[] | null> =>
  connection.withMailbox(
    path,
    { operation: 'fetch calendar parts', retryOnDisconnect: true },
    async (client, mailbox) => {
      requireSameUidValidity(path, BigInt(expected.uidValidity), mailbox);
      if (mailbox.exists === 0) {
        return null;
      }
      return readCalendar({ client, uid, cap, completeness: STRICT });
    },
  );

export const readCalendarParts = (
  connection: ImapConnection,
  path: string,
  uid: number,
  cap: ReceiveCap,
  expected?: CalendarReadExpectation,
): Promise<string[] | null> =>
  expected === undefined
    ? fetchCalendarParts(connection, path, uid, cap)
    : fetchCompleteCalendarParts(connection, path, uid, cap, expected);
