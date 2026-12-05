import type { RawMessage, RawMessageReadOptions } from '../../../src';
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
