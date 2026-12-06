import { describe, expect, it } from 'vitest';
import { calendarOf, eventData } from '../../support/calendar-fixtures';
import { deliverMail, seedAccount } from '../../support/fixtures';
import {
  inboxSelections,
  inboxState,
  isStored,
  largeBody,
  limitedEngine,
  receiveCapRejection,
  retryEntries,
  syncAccount,
  touchInbox,
} from '../../support/source-limit';

const failedSecond = async () => {
  const engine = limitedEngine();
  const { account, server } = await seedAccount(engine);
  expect((await syncAccount(engine, account)).ok).toBe(true);
  return { engine, account, server };
};

describe('retry scheduling with a source limit', () => {
  it('retries a failed UID of a quiet mailbox on the scheduled passes', async () => {
    const engine = limitedEngine();
    const { account, server } = await seedAccount(engine);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    ['m1', 'm2', 'm3'].forEach((id) => deliverMail(server, 'INBOX', { id, subject: id }));
    server.limits.failUids.add(2);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    expect(retryEntries(engine)).toMatchObject([{ uid: 2, passes: 0 }]);

    const retried: number[] = [];
    for (let pass = 1; pass <= 40; pass += 1) {
      const before = inboxSelections(server).length;
      expect((await syncAccount(engine, account)).ok).toBe(true);
      const selections = inboxSelections(server).slice(before);
      retried.push(...(selections.some((selection) => selection.kind === 'uids') ? [pass] : []));
    }

    expect(retried).toEqual([1, 2, 3, 4, 8, 16, 32]);
    expect(retryEntries(engine)).toMatchObject([{ uid: 2, passes: 40, retries: 7 }]);

    server.limits.failUids.clear();
    for (let pass = 41; pass <= 64; pass += 1) {
      await syncAccount(engine, account);
    }
    expect(isStored(engine, 'm2')).toBe(true);
    expect(retryEntries(engine)).toEqual([]);
  });

  it('fails the initial sync when every UID of a mailbox fails', async () => {
    const engine = limitedEngine();
    const { account, server } = await seedAccount(engine);
    ['m1', 'm2'].forEach((id) => deliverMail(server, 'INBOX', { id, subject: id }));
    server.limits.failUids.add(1);
    server.limits.failUids.add(2);

    const report = await syncAccount(engine, account);

    expect(report.ok).toBe(false);
    expect(report.error).toMatch(/^Fetching UID [12] failed$/);
    const states = [...engine.db.tables.syncStates.values()];
    expect(states.length).toBeGreaterThan(1);
    expect(inboxState(engine).initialWindow).not.toBeNull();
    expect(states.filter((state) => state.initialWindow !== null)).toEqual([inboxState(engine)]);
    expect(retryEntries(engine)).toEqual([]);

    server.limits.failUids.clear();
    expect((await syncAccount(engine, account)).ok).toBe(true);
    expect(isStored(engine, 'm1') && isStored(engine, 'm2')).toBe(true);
  });

  it('does not count a calendar retry created during the retry step', async () => {
    const { engine, account, server } = await failedSecond();
    engine.calendar.parser.register('invite-1', calendarOf('REQUEST', eventData()));
    deliverMail(server, 'INBOX', { id: 'm1', subject: 'm1' });
    deliverMail(server, 'INBOX', {
      id: 'invite-1',
      subject: 'Pozvánka',
      body: largeBody('Pozývam ťa'),
      headers: { 'X-Test-Calendar': 'invite-1' },
    });
    server.limits.failUids.add(2);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    expect(retryEntries(engine)).toMatchObject([{ kind: 'message', uid: 2 }]);
    server.limits.failUids.clear();
    server.limits.calendarFault = receiveCapRejection();
    touchInbox(server);

    expect((await syncAccount(engine, account)).ok).toBe(true);

    expect(isStored(engine, 'Pozvánka')).toBe(true);
    expect(retryEntries(engine)).toMatchObject([
      { kind: 'calendar', uid: 2, passes: 0, retries: 0 },
    ]);
    server.limits.calendarFault = null;
    touchInbox(server);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    expect(engine.calendar.parser.parsed).toEqual(['invite-1']);
    expect(retryEntries(engine)).toEqual([]);
  });

  it('keeps every retry unchanged when UIDVALIDITY changes before the uids selection', async () => {
    const { engine, account, server } = await failedSecond();
    ['m1', 'm2', 'm3'].forEach((id) => deliverMail(server, 'INBOX', { id, subject: id }));
    server.limits.failUids.add(3);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    server.limits.failUids.clear();
    const listed = retryEntries(engine);
    expect(listed).toMatchObject([{ kind: 'message', uid: 3 }]);
    server.beforeNextFetch = () => {
      server.resetUidValidity('INBOX');
    };
    touchInbox(server);

    await syncAccount(engine, account);

    expect(server.beforeNextFetch).toBeNull();
    expect(retryEntries(engine)).toEqual(listed);
    expect(isStored(engine, 'm3')).toBe(false);
  });

  it('changes no retry when the uids selection rejects partway', async () => {
    const { engine, account, server } = await failedSecond();
    ['m1', 'm2', 'm3', 'm4'].forEach((id) => deliverMail(server, 'INBOX', { id, subject: id }));
    server.limits.failUids.add(2);
    server.limits.failUids.add(3);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    server.limits.failUids.clear();
    const listed = retryEntries(engine);
    expect(listed).toMatchObject([{ uid: 2 }, { uid: 3 }]);
    server.limits.rejectAfter = { items: 1, error: new Error('Connection reset') };
    touchInbox(server);

    expect((await syncAccount(engine, account)).ok).toBe(false);

    expect(server.limits.rejectAfter).toBeNull();
    expect(isStored(engine, 'm2')).toBe(true);
    expect(retryEntries(engine)).toEqual(listed);
  });
});
