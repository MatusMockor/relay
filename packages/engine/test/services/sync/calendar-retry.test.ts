import type { MailAccount, MessageId } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { ProviderError } from '../../../src';
import { calendarOf, eventData } from '../../support/calendar-fixtures';
import { deliverMail, seedAccount } from '../../support/fixtures';
import type { FakeMailServer } from '../../support/mail/fake-mail-server';
import {
  inviteGate,
  largeBody,
  limitedEngine,
  receiveCapRejection,
  retryEntries,
  storedBySubject,
  syncAccount,
  touchInbox,
} from '../../support/source-limit';
import type { TestEngine } from '../../support/test-engine';

interface Deferred {
  readonly engine: TestEngine;
  readonly account: MailAccount;
  readonly server: FakeMailServer;
}

const SECTION_MISSING = 'IMAP calendar section 2 was not returned';
const STRUCTURE_MISSING = 'IMAP BODYSTRUCTURE of UID 3 was not returned';

const deliverInvite = (engine: TestEngine, server: FakeMailServer) => {
  engine.calendar.parser.register('invite-1', calendarOf('REQUEST', eventData()));
  deliverMail(server, 'INBOX', { id: 'small', subject: 'Malá' });
  deliverMail(server, 'INBOX', {
    id: 'invite-1',
    subject: 'Pozvánka',
    body: largeBody('Pozývam ťa'),
    headers: { 'X-Test-Calendar': 'invite-1' },
  });
};

const deferredInvite = async (fault: Error = receiveCapRejection()): Promise<Deferred> => {
  const engine = limitedEngine();
  const { account, server } = await seedAccount(engine);
  expect((await syncAccount(engine, account)).ok).toBe(true);
  deliverInvite(engine, server);
  server.limits.calendarFault = fault;
  expect((await syncAccount(engine, account)).ok).toBe(true);
  server.limits.calendarFault = null;
  expect(retryEntries(engine)).toMatchObject([{ kind: 'calendar', retries: 0 }]);
  return { engine, account, server };
};

const calendarRetryFor = async (engine: TestEngine, uid: number, messageId: MessageId) => {
  const small = storedBySubject(engine, 'Malá');
  await engine.repositories.syncRetries.record({
    accountId: small.accountId,
    mailboxId: small.mailboxId,
    kind: 'calendar',
    uidValidity: 1,
    uid,
    messageId,
    retries: 0,
    passes: 0,
    reason: 'deferred',
    updatedAt: '2026-11-15T10:00:00.000Z',
  });
};

describe('calendar retries with a source limit', () => {
  it.each([
    ['a requested section is missing', SECTION_MISSING],
    ['the BODYSTRUCTURE is omitted', STRUCTURE_MISSING],
  ])('keeps a calendar retry when %s', async (_case, reason) => {
    const { engine, account, server } = await deferredInvite(new ProviderError(reason));
    const invite = storedBySubject(engine, 'Pozvánka');
    expect(retryEntries(engine)).toMatchObject([{ uid: invite.uid, reason }]);
    server.limits.calendarFault = new ProviderError(reason);
    touchInbox(server);

    expect((await syncAccount(engine, account)).ok).toBe(true);

    expect(engine.calendar.parser.parsed).toEqual([]);
    expect(inviteGate(engine, invite.id)).toBeNull();
    expect(retryEntries(engine)).toMatchObject([
      { kind: 'calendar', uid: invite.uid, retries: 1, reason },
    ]);
  });

  it('defers a live invite whose calendar read sees a new UIDVALIDITY', async () => {
    const engine = limitedEngine();
    const { account, server } = await seedAccount(engine);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    deliverInvite(engine, server);
    server.limits.beforeCalendarRead = () => {
      server.limits.beforeCalendarRead = null;
      server.resetUidValidity('INBOX');
    };

    await syncAccount(engine, account);

    const invite = storedBySubject(engine, 'Pozvánka');
    expect(engine.calendar.parser.parsed).toEqual([]);
    expect(inviteGate(engine, invite.id)).toBeNull();
    expect(server.fetchedCalendarParts).toEqual([]);
    expect(retryEntries(engine)).toMatchObject([
      { kind: 'calendar', uid: invite.uid, uidValidity: 1, retries: 0, messageId: invite.id },
    ]);
  });

  it('removes a calendar retry only for real absence', async () => {
    const { engine, account, server } = await deferredInvite();
    const invite = storedBySubject(engine, 'Pozvánka');
    const small = storedBySubject(engine, 'Malá');
    await engine.repositories.syncRetries.remove(invite.mailboxId, 'calendar', [invite.uid]);
    await calendarRetryFor(engine, small.uid, small.id);
    touchInbox(server);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    expect(retryEntries(engine)).toEqual([]);

    await calendarRetryFor(engine, invite.uid, invite.id);
    server.limits.calendarFault = 'missing';
    touchInbox(server);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    expect(retryEntries(engine)).toEqual([]);

    server.limits.calendarFault = null;
    await calendarRetryFor(engine, invite.uid, 'msg-deleted' as MessageId);
    const reads = server.fetchedCalendarParts.length;
    touchInbox(server);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    expect(retryEntries(engine)).toEqual([]);
    expect(server.fetchedCalendarParts).toHaveLength(reads);
    expect(engine.calendar.parser.parsed).toEqual([]);
    expect(inviteGate(engine, invite.id)).toBeNull();
  });
});
