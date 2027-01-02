import { createAgentSources, HermesSession, NodeHttpTransport } from '@relay/agent-overview';
import { AGENT_ID, issueId, MemoryCredentials, PaperclipStub } from '@relay/agent-overview/testing';
import type { AgentRun } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AgentNotificationWorld } from './support/agent-notification-world';

describe('notifications about requests of Paperclip', () => {
  let stub: PaperclipStub;
  let world: AgentNotificationWorld;
  let listed: () => Promise<AgentRun[]>;

  const snapshot = { source: 'paperclip' } as const;
  const read = async () => world.read(await listed(), snapshot);

  const card = (id: string, sourceKind: string, minute = 0) => ({
    id: `karta-${id}`,
    sourceKind,
    whyNow: null,
    subject:
      sourceKind === 'review'
        ? { kind: 'issue', id: issueId(1), title: 'Ponuka', status: 'in_review' }
        : { kind: 'interaction', id, title: 'Otázka', metadata: { issueId: issueId(1) } },
    relatedIssue: sourceKind === 'review' ? null : { id: issueId(1), title: 'Ponuka' },
    detail: { kind: 'questions' },
    activityAt: new Date(world.time.now().getTime() + minute * 60_000).toISOString(),
  });
  const question = (id: string, minute = 0) => card(id, 'issue_thread_interaction', minute);
  const show = async (...cards: readonly unknown[]) => {
    stub.cards = [...cards];
    await read();
  };

  beforeEach(async () => {
    stub = await new PaperclipStub().start();
    world = new AgentNotificationWorld();
    const config = { connection: { kind: 'direct', baseUrl: stub.url }, webUrl: null } as const;
    const source = createAgentSources({
      config: { t3: null, hermes: null, paperclip: config },
      transport: new NodeHttpTransport(),
      t3Credentials: new MemoryCredentials(),
      hermesSession: new HermesSession(new MemoryCredentials()),
      now: () => world.time.now(),
    }).find(({ kind }) => kind === 'paperclip');
    const { signal } = new AbortController();
    listed = async () => (await source?.read(signal))?.runs ?? [];
    stub.live = [
      {
        id: 'run-1',
        agentId: AGENT_ID,
        status: 'running',
        issueId: issueId(1),
        createdAt: world.time.now().toISOString(),
      },
    ];
    await read();
  });

  afterEach(async () => {
    await stub.stop();
  });

  it('tells each of two requests of one task once', async () => {
    await show(question('q1'));
    expect(world.shown).toMatchObject([{ title: 'Paperclip · Otázka' }]);

    await show(question('q1', 1), question('q2'));
    expect(world.shown).toMatchObject([{}, { title: 'Paperclip · Čaká na teba' }]);

    await show(question('q1'), question('q2', 1));
    await show(question('q2'));
    await show(question('q2'));
    expect(world.shown).toHaveLength(2);
  });

  it('tells both when they came together only once', async () => {
    await show(question('q1'), question('q2'));
    await show(question('q2'));
    expect(world.shown).toHaveLength(1);
  });

  it('tells a question beside a review and a review beside a question', async () => {
    await show(card('r', 'review'));
    await show(card('r', 'review', 2), question('q1'));
    expect(world.shown).toHaveLength(2);

    await show(question('q1'));
    await show(question('q1'), card('r', 'review', 3));
    expect(world.shown).toHaveLength(3);

    await show(card('r', 'review', 4));
    expect(world.shown).toHaveLength(3);
  });

  it('tells again about a review that returned after more work', async () => {
    await show(card('r', 'review'));
    await show();
    await show(card('r', 'review', 5));
    expect(world.shown).toHaveLength(2);
  });

  it('drops a second request settled before it could be shown', async () => {
    await show(question('q1'));
    stub.cards = [question('q1'), question('q2')];
    world.publish(await listed(), snapshot);
    await show(question('q1'));
    expect(world.shown).toHaveLength(1);
  });
});
