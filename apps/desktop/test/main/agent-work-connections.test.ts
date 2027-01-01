import { AgentSourceError, AgentWorkError } from '@relay/agent-overview';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AgentWorkModuleWorld, HERMES_SERVER } from './support/agent-work-module';
import { HERMES_REF, type StubConnection, workDetail } from './support/stub-agent-work';

const offline = () => new AgentSourceError('offline', 'Hermes je nedostupný.');

describe('live connections of open agent runs', () => {
  let world: AgentWorkModuleWorld;

  beforeEach(async () => {
    world = await AgentWorkModuleWorld.start();
  });

  afterEach(async () => {
    await world.close();
  });

  const connected = async (count: number): Promise<StubConnection> => {
    await expect.poll(() => world.hermes.connections.length).toBe(count);
    return world.hermes.connections[count - 1] as StubConnection;
  };

  it('opens one connection for a run watched twice and closes it with the last viewer', async () => {
    const first = world.view();
    const connection = await connected(1);
    connection.emit({ type: 'detail', detail: workDetail(HERMES_REF) });
    connection.emit({
      type: 'entry',
      entry: { kind: 'step', id: 's', at: null, label: 'Krok', detail: null, state: 'done' },
    });
    await expect.poll(() => first.events.length).toBe(2);

    const second = world.view();
    await expect.poll(() => second.events.length).toBe(1);
    expect(second.events[0]).toMatchObject({ type: 'detail', detail: { entries: [{ id: 's' }] } });
    expect(world.hermes.connections).toHaveLength(1);

    first.leave();
    await expect.poll(first.ended).toBe(true);
    expect(connection.signal.aborted).toBe(false);
    second.leave();
    await expect.poll(second.ended).toBe(true);
    expect(connection.signal.aborted).toBe(true);
  });

  it('reconnects with growing pauses and reports one problem until it recovers', async () => {
    const viewer = world.view();
    (await connected(1)).drop(offline());
    await world.time.advance(999);
    expect(world.hermes.connections).toHaveLength(1);
    await world.time.advance(1);
    (await connected(2)).drop(offline());
    await world.time.advance(1_999);
    expect(world.hermes.connections).toHaveLength(2);
    await world.time.advance(1);
    (await connected(3)).emit({ type: 'detail', detail: workDetail(HERMES_REF) });

    await expect.poll(() => viewer.events.length).toBe(3);
    expect(viewer.events.map(({ type }) => type)).toEqual(['problem', 'recovered', 'detail']);
    expect(world.hermes.live).toHaveLength(1);
  });

  it('starts with the shortest pause again after a stable connection', async () => {
    world.view();
    for (const [index, pause] of [1_000, 2_000, 5_000].entries()) {
      (await connected(index + 1)).drop(offline());
      await world.time.advance(pause);
    }
    const stable = await connected(4);
    await world.time.advance(60_000);
    stable.drop(offline());
    await world.time.advance(1_000);

    await connected(5);
  });

  it('drops events of a lost connection', async () => {
    const viewer = world.view();
    const lost = await connected(1);
    lost.drop(offline());
    await world.time.advance(1_000);
    (await connected(2)).emit({ type: 'detail', detail: workDetail(HERMES_REF, 'Nové') });
    lost.emit({ type: 'detail', detail: workDetail(HERMES_REF, 'Staré') });

    await expect.poll(() => viewer.events.length).toBe(3);
    await world.time.advance(0);
    expect(viewer.events.at(-1)).toMatchObject({ detail: { title: 'Nové' } });
    expect(viewer.events).toHaveLength(3);
  });

  it('never gives an event of the previous run to the next one', async () => {
    const previous = world.view();
    const old = await connected(1);
    previous.leave();
    const next = world.view({ ...HERMES_REF, sessionId: 'session-2' });
    await connected(2);
    old.emit({ type: 'detail', detail: workDetail(HERMES_REF) });
    await world.time.advance(0);

    expect(previous.events).toEqual([]);
    expect(next.events).toEqual([]);
  });

  it.each([
    [new AgentSourceError('signInRequired', 'Prihlás sa.'), 'signInRequired'],
    [new AgentWorkError('notFound', 'Rozhovor už neexistuje.'), 'notFound'],
  ])('waits for a change of the source after %s', async (error, code) => {
    const viewer = world.view();
    (await connected(1)).drop(error);
    await expect.poll(() => viewer.events.length).toBe(1);
    expect(viewer.events).toMatchObject([{ type: 'problem', problem: { code } }]);
    await world.time.advance(3_600_000);
    expect(world.hermes.connections).toHaveLength(1);

    world.work.renew('hermes');
    (await connected(2)).emit({ type: 'detail', detail: workDetail(HERMES_REF) });
    await expect.poll(() => viewer.events.length).toBe(3);
  });

  it('does not ask again when the watch ends after a missing run', async () => {
    const viewer = world.view();
    const connection = await connected(1);
    const problem = { code: 'notFound' as const, message: 'Rozhovor už neexistuje.' };
    connection.emit({ type: 'problem', problem });
    connection.end();
    await expect.poll(() => viewer.events).toEqual([{ type: 'problem', problem }]);
    await world.time.advance(3_600_000);

    expect(world.hermes.connections).toHaveLength(1);
  });

  it('connects again when the watch ends by itself', async () => {
    world.view();
    (await connected(1)).end();
    await expect.poll(() => world.time.pendingCount).toBe(1);
    await world.time.advance(1_000);

    await connected(2);
  });

  it('logs an unexpected failure and shows the source as offline', async () => {
    const viewer = world.view();
    (await connected(1)).drop(new TypeError('broken'));

    await expect.poll(() => viewer.events.length).toBe(1);
    expect(viewer.events).toMatchObject([{ problem: { code: 'offline' } }]);
    expect(world.logs.messages()).toContain('Agent work connection failed unexpectedly');
  });

  it('closes the connection and ends the stream of a hidden source only', async () => {
    const viewer = world.view();
    const connection = await connected(1);
    await world.hide(['paperclip']);
    expect(connection.signal.aborted).toBe(false);

    await world.hide(['hermes']);
    expect(connection.signal.aborted).toBe(true);
    await expect.poll(viewer.ended).toBe(true);
    await world.time.advance(60_000);
    expect(world.hermes.connections).toHaveLength(1);

    await world.hide([]);
    world.view();
    await connected(2);
  });

  it('moves the open run to the new server after a change of the setup', async () => {
    world.view();
    const old = await connected(1);
    await world.config.apply({
      source: 'hermes',
      config: { ...HERMES_SERVER, baseUrl: 'https://other.example.test' },
    });
    world.work.renew('hermes');

    expect(old.signal.aborted).toBe(true);
    await connected(2);
    expect(world.created).toBe(2);
    expect(world.hermes.live).toHaveLength(1);
  });

  it('reports a removed source without trying again', async () => {
    const viewer = world.view();
    await connected(1);
    await world.config.apply({ source: 'hermes', config: null });
    world.work.renew('hermes');

    await expect.poll(() => viewer.events.length).toBe(1);
    expect(viewer.events).toMatchObject([{ problem: { code: 'notConfigured' } }]);
    expect(world.time.pendingCount).toBe(0);
  });

  it('closes everything when the app quits', async () => {
    const viewer = world.view();
    const connection = await connected(1);
    world.work.close();

    expect(connection.signal.aborted).toBe(true);
    await expect.poll(viewer.ended).toBe(true);
    await world.time.advance(60_000);
    expect(world.hermes.connections).toHaveLength(1);
  });
});
