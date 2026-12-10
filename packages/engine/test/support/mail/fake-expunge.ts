import {
  type ExpungeRequest,
  type ExpungeResult,
  type ExpungeTarget,
  ExpungeUnsupportedError,
  ProviderError,
  ValidationError,
} from '../../../src';
import { ExpungeRequestSchema } from '@relay/shared/domain';
import { ensureAllMail } from './fake-gmail-messages';
import type { FakeMailbox, FakeMailServer, RemoteMessageRecord } from './fake-mail-server';
import { uidValidityMismatch } from './fake-uid-validity';

export class FakeExpungeControls {
  readonly requests: { path: string; request: ExpungeRequest }[] = [];
  readonly emailIdSearches: { path: string; emailIds: string[] }[] = [];
  readonly survivors = new Set<string>();
  failExpungeIn: string | null = null;
  failEmailIdSearchIn: string | null = null;
  beforeExpunge: (() => Promise<void>) | null = null;
}

const MESSAGE_ID = /^Message-ID:\s*(<[^>]+>)/im;

const messageIdOf = (record: RemoteMessageRecord): string | null => {
  const headers = new TextDecoder().decode(record.source).split('\r\n\r\n')[0] ?? '';
  return MESSAGE_ID.exec(headers)?.[1] ?? null;
};

const isSameMessage = (target: ExpungeTarget, record: RemoteMessageRecord): boolean => {
  if (target.emailId !== null) {
    return record.emailId === target.emailId;
  }
  return target.messageId !== null && messageIdOf(record) === target.messageId;
};

const survivorRevival = (
  server: FakeMailServer,
  record: RemoteMessageRecord,
): (() => void) | null => {
  const emailId = record.emailId;
  const state = emailId === null ? undefined : server.gmailMessages.get(emailId);
  if (emailId === null || state === undefined || !server.expunges.survivors.has(emailId)) {
    return null;
  }
  return () => {
    server.gmailMessages.set(emailId, state);
    ensureAllMail(server, state);
  };
};

const sortedUidsOf = (targets: readonly ExpungeTarget[]): number[] =>
  targets.map((target) => target.uid).sort((left, right) => left - right);

const refusalOf = (
  server: FakeMailServer,
  mailbox: FakeMailbox,
  request: ExpungeRequest,
): Error | null => {
  if (!server.uidplus) {
    return new ExpungeUnsupportedError(mailbox.path);
  }
  return uidValidityMismatch(mailbox, request.uidValidity);
};

export const expungeFakeRecords = async (
  server: FakeMailServer,
  mailbox: FakeMailbox,
  request: ExpungeRequest,
): Promise<ExpungeResult> => {
  const controls = server.expunges;
  controls.requests.push({ path: mailbox.path, request });
  if (!ExpungeRequestSchema.safeParse(request).success) {
    return Promise.reject(new ValidationError('Invalid expunge request'));
  }
  if (request.targets.length === 0) {
    return { expunged: [], absent: [], mismatched: [], remaining: [] };
  }
  const refused = refusalOf(server, mailbox, request);
  if (refused !== null) {
    return Promise.reject(refused);
  }
  const gate = controls.beforeExpunge;
  controls.beforeExpunge = null;
  await gate?.();
  const changed = refusalOf(server, mailbox, request);
  if (changed !== null) {
    return Promise.reject(changed);
  }
  if (controls.failExpungeIn === mailbox.path) {
    return Promise.reject(new ProviderError(`Expunge in ${mailbox.path} failed`));
  }
  const absent = request.targets.filter((target) => !mailbox.messages.has(target.uid));
  const present = request.targets.filter((target) => mailbox.messages.has(target.uid));
  const matched = present.filter((target) =>
    isSameMessage(target, server.record(mailbox.path, target.uid)),
  );
  matched.forEach((target) => {
    const revive = survivorRevival(server, server.record(mailbox.path, target.uid));
    server.expunge(mailbox.path, target.uid);
    revive?.();
  });
  return {
    expunged: sortedUidsOf(matched),
    absent: sortedUidsOf(absent),
    mismatched: sortedUidsOf(present.filter((target) => !matched.includes(target))),
    remaining: [],
  };
};

export const searchFakeEmailIds = (
  server: FakeMailServer,
  mailbox: FakeMailbox,
  emailIds: readonly string[],
): Promise<string[]> => {
  server.expunges.emailIdSearches.push({ path: mailbox.path, emailIds: [...emailIds] });
  if (!server.gmail || server.expunges.failEmailIdSearchIn === mailbox.path) {
    return Promise.reject(new ProviderError(`Cannot search ${mailbox.path} by Gmail message id`));
  }
  const held = new Set([...mailbox.messages.values()].map((record) => record.emailId));
  return Promise.resolve([...new Set(emailIds)].filter((emailId) => held.has(emailId)));
};
