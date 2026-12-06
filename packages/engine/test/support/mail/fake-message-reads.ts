import {
  MessageSourceTooLargeError,
  type RawMessage,
  type RawMessageReadOptions,
  type RemoteBodyText,
  type RemoteBodyTextOptions,
  UidValidityChangedError,
} from '../../../src';
import type { FakeMailbox, FakeMailServer, RemoteMessageRecord } from './fake-mail-server';
import { calendarHeaders, toRaw } from './fake-records';

type ReadLog = (server: FakeMailServer) => { path: string; uid: number }[];

export interface FakeMessageRead {
  readonly server: FakeMailServer;
  readonly mailbox: FakeMailbox;
  readonly path: string;
  readonly uid: number;
}

const boundedRaw = (
  server: FakeMailServer,
  raw: RawMessage,
  { maxSourceBytes }: RawMessageReadOptions,
): Promise<RawMessage> => {
  if (maxSourceBytes === undefined) {
    return Promise.resolve(raw);
  }
  if (server.refuseOversizedSources && raw.source.byteLength > maxSourceBytes) {
    return Promise.reject(new MessageSourceTooLargeError(maxSourceBytes));
  }
  return Promise.resolve({ ...raw, source: raw.source.slice(0, maxSourceBytes + 1) });
};

const fetchRecord = (
  { server, mailbox, path, uid }: FakeMessageRead,
  log: ReadLog,
): Promise<RemoteMessageRecord | null> => {
  log(server).push({ path, uid });
  if (server.failFetchUid === uid) {
    return Promise.reject(server.failFetchError ?? new Error('Connection reset'));
  }
  return Promise.resolve(mailbox.messages.get(uid) ?? null);
};

export const readFakeMessage = async (
  read: FakeMessageRead,
  options: RawMessageReadOptions,
): Promise<RawMessage | null> => {
  const record = await fetchRecord(read, (server) => server.fetchedMessages);
  return record === null ? null : boundedRaw(read.server, toRaw(read.path, record), options);
};

export const readFakeCalendarParts = async (
  read: FakeMessageRead,
  expected?: { readonly uidValidity: number },
): Promise<string[] | null> => {
  read.server.limits.beforeCalendarRead?.();
  if (expected !== undefined && expected.uidValidity !== read.mailbox.uidValidity) {
    return Promise.reject(
      new UidValidityChangedError(read.path, expected.uidValidity, read.mailbox.uidValidity),
    );
  }
  const record = await fetchRecord(read, (server) => server.fetchedCalendarParts);
  const fault = read.server.limits.calendarFault;
  if (fault instanceof Error) {
    return Promise.reject(fault);
  }
  return record === null || fault === 'missing' ? null : calendarHeaders(record.source);
};

const CALENDAR_LINE = /^X-Test-Calendar:.*\r\n/gim;

export const messageIdOf = (text: string): string | null =>
  /^Message-ID:\s*(.+)$/im.exec(text)?.[1]?.trim() ?? null;

const bodyTextOf = (
  server: FakeMailServer,
  source: Uint8Array,
  maxBytes: number,
): RemoteBodyText => {
  if (server.bodyTextFault === 'incomplete') {
    return { kind: 'incomplete', bytes: 0 };
  }
  if (source.byteLength <= maxBytes && server.bodyTextFault === null) {
    return { kind: 'source', source: new Uint8Array(source), bytes: source.byteLength };
  }
  const text = new TextDecoder().decode(source);
  const parts = new TextEncoder().encode(text.replace(CALENDAR_LINE, ''));
  if (parts.byteLength > maxBytes) {
    return { kind: 'too_large', messageIdHeader: messageIdOf(text), bytes: maxBytes + 1 };
  }
  const complete = server.bodyTextFault !== 'partial';
  return { kind: 'parts', source: parts, complete, bytes: parts.byteLength };
};

export const readFakeBodyText = async (
  read: FakeMessageRead,
  { uidValidity, maxBytes }: RemoteBodyTextOptions,
): Promise<RemoteBodyText | null> => {
  read.server.fetchedBodyTexts.push({ path: read.path, uid: read.uid, maxBytes });
  read.server.beforeBodyText?.();
  if (read.mailbox.uidValidity !== uidValidity) {
    return Promise.reject(
      new UidValidityChangedError(read.path, uidValidity, read.mailbox.uidValidity),
    );
  }
  const record = await fetchRecord(read, () => []);
  if (record === null) {
    return null;
  }
  const text = bodyTextOf(read.server, record.source, maxBytes);
  read.server.bodyTextReceipts.push({ uid: read.uid, bytes: text.bytes });
  return text;
};
