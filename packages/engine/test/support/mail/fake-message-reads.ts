import type {
  RawMessage,
  RawMessageReadOptions,
  RemoteBodyText,
  RemoteBodyTextOptions,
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

const boundedRaw = (raw: RawMessage, options: RawMessageReadOptions): RawMessage => {
  if (options.maxSourceBytes === undefined) {
    return raw;
  }
  return { ...raw, source: raw.source.slice(0, options.maxSourceBytes + 1) };
};

const fetchRecord = (
  { server, mailbox, path, uid }: FakeMessageRead,
  log: ReadLog,
): Promise<RemoteMessageRecord | null> => {
  log(server).push({ path, uid });
  if (server.failFetchUid === uid) {
    return Promise.reject(new Error('Connection reset'));
  }
  return Promise.resolve(mailbox.messages.get(uid) ?? null);
};

export const readFakeMessage = async (
  read: FakeMessageRead,
  options: RawMessageReadOptions,
): Promise<RawMessage | null> => {
  const record = await fetchRecord(read, (server) => server.fetchedMessages);
  return record === null ? null : boundedRaw(toRaw(read.path, record), options);
};

export const readFakeCalendarParts = async (read: FakeMessageRead): Promise<string[] | null> => {
  const record = await fetchRecord(read, (server) => server.fetchedCalendarParts);
  return record === null ? null : calendarHeaders(record.source);
};

const bodyTextOf = (source: Uint8Array, maxBytes: number): RemoteBodyText => {
  const text = new TextDecoder().decode(source);
  const split = text.indexOf('\r\n\r\n');
  const body = split === -1 ? '' : text.slice(split + 4);
  if (new TextEncoder().encode(body).byteLength > maxBytes) {
    return { kind: 'too_large' };
  }
  const header = /^Message-ID:\s*(.+)$/im.exec(split === -1 ? text : text.slice(0, split));
  return {
    kind: 'body',
    messageIdHeader: header?.[1]?.trim() ?? null,
    textBody: body,
    htmlBody: null,
  };
};

export const readFakeBodyText = async (
  read: FakeMessageRead,
  { maxBytes }: RemoteBodyTextOptions,
): Promise<RemoteBodyText | null> => {
  read.server.fetchedBodyTexts.push({ path: read.path, uid: read.uid, maxBytes });
  const record = await fetchRecord(read, () => []);
  return record === null ? null : bodyTextOf(record.source, maxBytes);
};
