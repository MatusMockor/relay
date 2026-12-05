import type { MailAccount } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { retryDue } from '../../../src';
import { calendarOf, eventData } from '../../support/calendar-fixtures';
import { deliverMail, present, seedAccount } from '../../support/fixtures';
import type { FakeMailServer } from '../../support/mail/fake-mail-server';
import {
  inboxSelections,
  inboxState,
  inviteGate,
  isStored,
  largeBody,
  limitedEngine,
  memoryRetries,
  receiveCapRejection,
  retryEntries,
  storedBySubject,
  syncAccount,
  touchInbox,
} from '../../support/source-limit';
import { createTestEngine, type TestEngine } from '../../support/test-engine';

interface Seeded {
  readonly engine: TestEngine;
  readonly account: MailAccount;
  readonly server: FakeMailServer;
}

const syncedInbox = async (): Promise<Seeded> => {
  const engine = limitedEngine();
  const { account, server } = await seedAccount(engine);
  expect((await syncAccount(engine, account)).ok).toBe(true);
  return { engine, account, server };
};

const withFailedSecond = async (): Promise<Seeded> => {
  const seeded = await syncedInbox();
  const { engine, account, server } = seeded;
  ['m1', 'm2', 'm3'].forEach((id) => deliverMail(server, 'INBOX', { id, subject: id }));
  server.limits.failUids.add(2);
  expect((await syncAccount(engine, account)).ok).toBe(true);
  return seeded;
};

const selectsUid = (server: FakeMailServer, uid: number, from: number): boolean =>
  inboxSelections(server)
    .slice(from)
    .some((selection) => selection.kind === 'uids' && selection.uids.includes(uid));

describe('sync retries with a source limit', () => {
  it('records a failed message for retry and syncs the next', async () => {
    const { engine } = await withFailedSecond();

    expect(isStored(engine, 'm1')).toBe(true);
    expect(isStored(engine, 'm2')).toBe(false);
    expect(isStored(engine, 'm3')).toBe(true);
    expect(inboxState(engine).lastUid).toBe(3);
    expect(retryEntries(engine)).toMatchObject([
      { kind: 'message', uid: 2, retries: 0, passes: 0, messageId: null, uidValidity: 1 },
    ]);
  });

  it('retries a listed UID first on the next pass', async () => {
    const { engine, account, server } = await withFailedSecond();
    server.limits.failUids.clear();
    server.limits.selections.length = 0;
    touchInbox(server);

    expect((await syncAccount(engine, account)).ok).toBe(true);

    expect(isStored(engine, 'm2')).toBe(true);
    expect(retryEntries(engine)).toEqual([]);
    expect(inboxSelections(server)).toMatchObject([
      { kind: 'uids', uidValidity: 1, uids: [2] },
      { kind: 'since', cursor: { lastUid: 3 } },
    ]);
  });

  it('keeps retrying a failing UID with backoff', async () => {
    const { engine, account, server } = await withFailedSecond();
    const retried: number[] = [];
    for (let pass = 1; pass <= 200; pass += 1) {
      const before = inboxSelections(server).length;
      touchInbox(server);
      expect((await syncAccount(engine, account)).ok).toBe(true);
      retried.push(...(selectsUid(server, 2, before) ? [pass] : []));
    }

    expect(retried).toEqual([1, 2, 3, 4, 8, 16, 32, 64, 128, 192]);
    const warnings = engine.logger.entries.filter(
      (entry) => entry.level === 'warn' && entry.context.uid === 2,
    );
    expect(warnings).toHaveLength(1);
    expect(retryEntries(engine)).toMatchObject([{ uid: 2, kind: 'message', retries: 10 }]);

    server.limits.failUids.clear();
    let storedAt = 0;
    for (let pass = 201; pass <= 256 && storedAt === 0; pass += 1) {
      touchInbox(server);
      await syncAccount(engine, account);
      storedAt = isStored(engine, 'm2') ? pass : 0;
    }
    expect(storedAt).toBe(256);
    expect(retryEntries(engine)).toEqual([]);
  });

  it('keeps a rejected retry due on the next pass', async () => {
    const { engine, account, server } = await withFailedSecond();
    const [entry] = retryEntries(engine);
    await engine.repositories.syncRetries.record({ ...present(entry), passes: 63 });
    server.limits.reject = new Error('Could not connect to the IMAP server');
    touchInbox(server);
    const before = inboxSelections(server).length;

    expect((await syncAccount(engine, account)).ok).toBe(false);
    expect(selectsUid(server, 2, before)).toBe(true);
    expect(retryEntries(engine)).toMatchObject([{ uid: 2, passes: 63, retries: 0 }]);

    server.limits.reject = null;
    const retry = inboxSelections(server).length;
    touchInbox(server);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    expect(selectsUid(server, 2, retry)).toBe(true);
    expect(retryEntries(engine)).toMatchObject([{ uid: 2, passes: 64, retries: 1 }]);

    const later = inboxSelections(server).length;
    touchInbox(server);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    expect(selectsUid(server, 2, later)).toBe(false);
  });

  it('drops a listed UID only when the server no longer has it', async () => {
    const gone = await withFailedSecond();
    gone.server.limits.failUids.clear();
    gone.server.expunge('INBOX', 2);
    expect((await syncAccount(gone.engine, gone.account)).ok).toBe(true);
    expect(retryEntries(gone.engine)).toEqual([]);

    const unreachable = await withFailedSecond();
    unreachable.server.limits.failUids.clear();
    unreachable.server.expunge('INBOX', 2);
    unreachable.server.limits.failProbe = true;
    const listed = retryEntries(unreachable.engine);
    await syncAccount(unreachable.engine, unreachable.account);
    expect(retryEntries(unreachable.engine)).toEqual(listed);
  });

  it('claims a deferred invite on a later pass', async () => {
    const { engine, account, server } = await syncedInbox();
    engine.calendar.parser.register('invite-1', calendarOf('REQUEST', eventData()));
    deliverMail(server, 'INBOX', { id: 'small', subject: 'Malá' });
    deliverMail(server, 'INBOX', {
      id: 'invite-1',
      subject: 'Pozvánka',
      body: largeBody('Pozývam ťa'),
      headers: { 'X-Test-Calendar': 'invite-1' },
    });
    server.limits.calendarFault = receiveCapRejection();

    expect((await syncAccount(engine, account)).ok).toBe(true);
    const invite = storedBySubject(engine, 'Pozvánka');
    expect(engine.calendar.parser.parsed).toEqual([]);
    expect(retryEntries(engine)).toMatchObject([
      { kind: 'calendar', uid: invite.uid, messageId: invite.id, retries: 0 },
    ]);

    server.limits.calendarFault = null;
    touchInbox(server);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    expect(engine.calendar.parser.parsed).toEqual(['invite-1']);
    expect(inviteGate(engine, invite.id)).not.toBeNull();
    expect(retryEntries(engine)).toEqual([]);

    touchInbox(server);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    expect(engine.calendar.parser.parsed).toEqual(['invite-1']);
  });

  it('keeps a deferred invite when UIDVALIDITY changes before the claim', async () => {
    const { engine, account, server } = await syncedInbox();
    engine.calendar.parser.register('invite-1', calendarOf('REQUEST', eventData()));
    deliverMail(server, 'INBOX', { id: 'small', subject: 'Malá' });
    deliverMail(server, 'INBOX', {
      id: 'invite-1',
      subject: 'Pozvánka',
      body: largeBody('Pozývam ťa'),
      headers: { 'X-Test-Calendar': 'invite-1' },
    });
    server.limits.calendarFault = receiveCapRejection();
    await syncAccount(engine, account);
    const invite = storedBySubject(engine, 'Pozvánka');
    server.limits.calendarFault = null;
    const deferred = retryEntries(engine);
    const reads: number[] = [];
    server.limits.beforeCalendarRead = () => {
      server.limits.beforeCalendarRead = null;
      reads.push(invite.uid);
      server.resetUidValidity('INBOX');
    };
    touchInbox(server);

    await syncAccount(engine, account);

    expect(reads).toEqual([invite.uid]);
    expect(server.fetchedCalendarParts).toHaveLength(1);
    expect(engine.calendar.parser.parsed).toEqual([]);
    expect(inviteGate(engine, invite.id)).toBeNull();
    expect(deferred).toMatchObject([
      { kind: 'calendar', uid: invite.uid, uidValidity: 1, retries: 0 },
    ]);
    expect(retryEntries(engine)).toEqual(deferred);
  });

  it('does not advance when every UID of the pass fails', async () => {
    const { engine, account, server } = await syncedInbox();
    deliverMail(server, 'INBOX', { id: 'm1', subject: 'm1' });
    deliverMail(server, 'INBOX', { id: 'm2', subject: 'm2' });
    server.limits.failUids.add(1);
    server.limits.failUids.add(2);

    expect((await syncAccount(engine, account)).ok).toBe(false);
    expect(inboxState(engine).lastUid).toBe(0);
    expect(retryEntries(engine)).toEqual([]);

    server.limits.failUids.clear();
    server.limits.selections.length = 0;
    expect((await syncAccount(engine, account)).ok).toBe(true);
    expect(inboxSelections(server)).toMatchObject([{ kind: 'since', cursor: { lastUid: 0 } }]);
    expect(isStored(engine, 'm1') && isStored(engine, 'm2')).toBe(true);
  });

  it('does not advance when the connection cannot be opened', async () => {
    const { engine, account, server } = await withFailedSecond();
    const listed = retryEntries(engine);
    deliverMail(server, 'INBOX', { id: 'm4', subject: 'm4' });
    server.limits.reject = new Error('Could not connect to the IMAP server');

    expect((await syncAccount(engine, account)).ok).toBe(false);

    expect(inboxState(engine).lastUid).toBe(3);
    expect(retryEntries(engine)).toEqual(listed);
    expect(isStored(engine, 'm4')).toBe(false);
  });

  it('clears the retries when UIDVALIDITY changes', async () => {
    const { engine, account, server } = await withFailedSecond();
    server.limits.failUids.clear();
    server.resetUidValidity('INBOX');

    expect((await syncAccount(engine, account)).ok).toBe(true);

    expect(retryEntries(engine)).toEqual([]);
    expect(memoryRetries(engine).calls).toContain('clear');
  });

  it('retryDue follows the backoff', () => {
    [1, 2, 3, 4, 8, 16, 32, 64, 128, 192].forEach((passes) => {
      expect(retryDue(passes)).toBe(true);
    });
    [5, 7, 9, 63, 65, 100].forEach((passes) => {
      expect(retryDue(passes)).toBe(false);
    });
  });

  it('keeps passes without a source limit away from the retry list', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    deliverMail(server, 'INBOX', { id: 'm1', subject: 'm1' });
    await syncAccount(engine, account);
    deliverMail(server, 'INBOX', { id: 'm2', subject: 'm2', body: largeBody('Veľká') });

    expect((await syncAccount(engine, account)).ok).toBe(true);

    expect(memoryRetries(engine).calls).toEqual([]);
  });
});
