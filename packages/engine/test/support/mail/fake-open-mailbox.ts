import type { FakeMailbox, FakeMailServer } from './fake-mail-server';
import { uidValidityMismatch } from './fake-uid-validity';

export interface OpenedMailbox {
  readonly mailbox: FakeMailbox;
  readonly server: FakeMailServer;
}

export const streamFakeMailbox = (
  server: FakeMailServer | null,
  path: string,
  failure: string,
): OpenedMailbox | Error => {
  const mailbox = server?.find(path) ?? null;
  if (server === null || mailbox === null) {
    return new Error(failure);
  }
  if (server.failOperations !== null) {
    return new Error(server.failOperations);
  }
  return { mailbox, server };
};

export const openFakeStream = (
  server: FakeMailServer | null,
  connected: boolean,
  path: string,
  uidValidity: number | null,
): OpenedMailbox | Error => {
  const beforeFetch = server?.beforeNextFetch ?? null;
  if (server !== null) {
    server.beforeNextFetch = null;
  }
  beforeFetch?.(path);
  const opened = streamFakeMailbox(connected ? server : null, path, `Cannot fetch ${path}`);
  if (opened instanceof Error) {
    return opened;
  }
  return uidValidityMismatch(opened.mailbox, uidValidity) ?? opened;
};
