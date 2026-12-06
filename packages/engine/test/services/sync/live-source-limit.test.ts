import { describe, expect, it } from 'vitest';
import { enableJiraTasks } from '../../support/automations';
import { calendarOf, eventData } from '../../support/calendar-fixtures';
import type { Message } from '@relay/shared/domain';
import { deliverMail, seedAccount } from '../../support/fixtures';
import type { FakeMailServer } from '../../support/mail/fake-mail-server';
import { SimpleMessageParser } from '../../support/mail/simple-message-parser';
import {
  bodyStateOf,
  inviteGate,
  largeBody,
  limitedEngine,
  receiveCapRejection,
  SOURCE_LIMIT,
  SourceChunkLog,
  storedBySubject,
  syncAccount,
  touchInbox,
} from '../../support/source-limit';
import { createTestEngine, TEST_NOW, type TestEngine, USER_ID } from '../../support/test-engine';

const inboxThreads = async (engine: TestEngine) =>
  (await engine.services.inbox.list(USER_ID, { view: 'inbox', limit: 50 })).items;

const deliverInvite = (engine: TestEngine, server: FakeMailServer) => {
  engine.calendar.parser.register('invite-1', calendarOf('REQUEST', eventData()));
  return deliverMail(server, 'INBOX', {
    id: 'invite-1',
    subject: 'Pozvánka',
    body: largeBody('Pozývam ťa na plánovanie'),
    headers: { 'X-Test-Calendar': 'invite-1' },
  });
};

const refetchInFull = async (engine: TestEngine, server: FakeMailServer, invite: Message) => {
  const { uid } = invite;
  const record = server.record('INBOX', uid);
  const header = new TextDecoder().decode(record.source).split('\r\n\r\n')[0] ?? '';
  const small = new TextEncoder().encode(`${header}\r\n\r\nPozývam ťa.`);
  server.mailbox('INBOX').messages.set(uid, { ...record, source: small });
  await engine.repositories.syncRetries.record({
    accountId: invite.accountId,
    mailboxId: invite.mailboxId,
    kind: 'message',
    uidValidity: 1,
    uid,
    messageId: null,
    retries: 0,
    passes: 0,
    reason: 'refetch',
    updatedAt: '2026-11-15T10:00:00.000Z',
  });
};

describe('live sync with a source limit', () => {
  it('ingests an oversized new message from its summary with live effects', async () => {
    const engine = limitedEngine();
    const { account, server } = await seedAccount(engine);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    engine.events.clear();
    deliverMail(server, 'INBOX', { id: 'small-1', subject: 'Malá prvá' });
    deliverMail(server, 'INBOX', {
      id: 'large',
      subject: 'Veľká',
      body: largeBody('Veľká príloha'),
    });
    deliverMail(server, 'INBOX', { id: 'small-2', subject: 'Malá druhá' });

    const report = await syncAccount(engine, account);

    expect(report).toMatchObject({ ok: true, newMessages: 3 });
    const large = storedBySubject(engine, 'Veľká');
    expect(large.bodyState).toBe('remote');
    expect(bodyStateOf(engine, 'Malá prvá')).toBe('local');
    expect(bodyStateOf(engine, 'Malá druhá')).toBe('local');
    const thread = (await inboxThreads(engine)).find((item) => item.id === large.threadId);
    expect(thread?.snippet).toBe(largeBody('Veľká príloha').slice(0, 140));
    const subjects = ['Malá prvá', 'Veľká', 'Malá druhá'];
    const upserted = engine.events.ofType('message.upserted').map((e) => e.data.message.subject);
    expect([...upserted].sort()).toEqual([...subjects].sort());
    const threadIds = engine.events.ofType('thread.upserted').map((event) => event.data.thread.id);
    subjects.forEach((subject) => {
      expect(threadIds).toContain(storedBySubject(engine, subject).threadId);
    });
    expect(server.limits.yielded.map((item) => item.kind)).toEqual(['source', 'summary', 'source']);
  });

  it('claims the invite only from the calendar parts', async () => {
    const engine = limitedEngine();
    const { account, server } = await seedAccount(engine);
    await syncAccount(engine, account);
    const uid = deliverInvite(engine, server);

    expect((await syncAccount(engine, account)).ok).toBe(true);

    const invite = storedBySubject(engine, 'Pozvánka');
    expect(invite.bodyState).toBe('remote');
    expect(server.fetchedCalendarParts).toEqual([{ path: 'INBOX', uid }]);
    expect(engine.calendar.parser.parsed).toEqual(['invite-1']);
    expect(inviteGate(engine, invite.id)).not.toBeNull();
  });

  it.each([
    ['returns no parts', 'missing' as const],
    ['rejects over its receive cap', receiveCapRejection()],
  ])('keeps the invite gate open when the calendar read %s', async (_label, fault) => {
    const engine = limitedEngine();
    const { account, server } = await seedAccount(engine);
    await syncAccount(engine, account);
    deliverMail(server, 'INBOX', { id: 'small', subject: 'Malá' });
    deliverInvite(engine, server);
    server.limits.calendarFault = fault;

    expect((await syncAccount(engine, account)).ok).toBe(true);

    const invite = storedBySubject(engine, 'Pozvánka');
    expect(inviteGate(engine, invite.id)).toBeNull();
    expect(engine.calendar.parser.parsed).toEqual([]);
    server.limits.calendarFault = null;
    await refetchInFull(engine, server, invite);
    touchInbox(server);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    expect(inviteGate(engine, invite.id)).not.toBeNull();
    expect(engine.calendar.parser.parsed).toEqual(['invite-1']);
  });

  it('bounds what an initial chunk holds', async () => {
    const log = new SourceChunkLog(new SimpleMessageParser());
    const engine = limitedEngine(
      { firstBatchSize: 1, firstPageConversations: 1 },
      { messageParser: log },
    );
    const { account, server } = await seedAccount(engine);
    server.limits.onSelection = () => {
      log.selected();
    };
    ['INBOX', 'Archive'].forEach((path) => {
      Array.from({ length: 6 }, (_, index) => `${path}-${String(index)}`).forEach((id) => {
        deliverMail(server, path, { id, subject: id, body: 'y'.repeat(500_000) });
      });
    });

    expect((await syncAccount(engine, account)).ok).toBe(true);

    expect(engine.db.tables.messages.size).toBe(12);
    const chunks = log.chunkBytes();
    expect(chunks.reduce((sum, bytes) => sum + bytes, 0)).toBeGreaterThan(6_000_000);
    chunks.forEach((bytes) => {
      expect(bytes).toBeLessThanOrEqual(SOURCE_LIMIT.maxBatchBytes);
    });
  });

  it('ingests the initial window within the limit', async () => {
    const engine = limitedEngine();
    const { account, server } = await seedAccount(engine);
    deliverMail(server, 'INBOX', { id: 'small-1', subject: 'Malá prvá' });
    deliverMail(server, 'INBOX', { id: 'large', subject: 'Veľká', body: largeBody('Veľká') });
    deliverMail(server, 'INBOX', { id: 'small-2', subject: 'Malá druhá' });

    expect((await syncAccount(engine, account)).ok).toBe(true);

    expect(bodyStateOf(engine, 'Malá prvá')).toBe('local');
    expect(bodyStateOf(engine, 'Veľká')).toBe('remote');
    expect(bodyStateOf(engine, 'Malá druhá')).toBe('local');
  });

  it('keeps full sources without a limit', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    deliverMail(server, 'INBOX', { id: 'small-1', subject: 'Malá prvá' });
    deliverMail(server, 'INBOX', { id: 'large', subject: 'Veľká', body: largeBody('Veľká') });
    await syncAccount(engine, account);
    deliverMail(server, 'INBOX', {
      id: 'large-2',
      subject: 'Veľká druhá',
      body: largeBody('Druhá'),
    });

    expect((await syncAccount(engine, account)).ok).toBe(true);

    expect([...engine.db.tables.messages.values()].map((m) => m.bodyState ?? 'local')).toEqual([
      'local',
      'local',
      'local',
    ]);
    expect(server.limits.selections).toEqual([]);
  });

  it('claims the Jira gate for a live summary', async () => {
    const engine = limitedEngine();
    await enableJiraTasks(engine);
    const { account, server } = await seedAccount(engine);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    deliverMail(server, 'INBOX', {
      id: 'jira-1',
      from: { name: 'Jira', email: 'jira@company.atlassian.test' },
      subject: '[REL-12] Payment page crashes',
      body: largeBody('Platobná stránka padá'),
      headers: { 'X-Jira-Event': 'mention' },
    });

    expect((await syncAccount(engine, account)).ok).toBe(true);

    const issue = storedBySubject(engine, '[REL-12] Payment page crashes');
    expect(bodyStateOf(engine, issue.subject)).toBe('remote');
    expect(engine.db.tables.messageEffects.get(issue.id)).toEqual({ jira: TEST_NOW, invite: null });
    const tasks = await engine.services.tasks.list(USER_ID, { limit: 50 });
    expect(tasks.items.map(({ state }) => state)).toEqual(['open']);
  });
});
