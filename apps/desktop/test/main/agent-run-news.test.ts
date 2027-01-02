import { type AgentRun, defaultAgentNotifications } from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { AgentNotificationWorld } from './support/agent-notification-world';
import { HERMES_REF, PAPERCLIP_REF } from './support/stub-agent-work';

describe('what is new about agents', () => {
  let world: AgentNotificationWorld;

  beforeEach(() => {
    world = new AgentNotificationWorld();
  });

  it('is quiet on the first reading, after an outage and after connecting again', async () => {
    const asking = world.run({ state: 'needsMe' });
    await world.read([asking]);
    await world.read([], { status: 'offline' });
    await world.read([asking, world.other({ state: 'failed' })]);
    world.changes.publish({ type: 'source.removed', source: 'hermes' });
    await world.read([asking, world.other({ state: 'needsMe' })]);

    expect(world.shown).toEqual([]);
  });

  it('is quiet about a part of a source that was not read for a while', async () => {
    await world.read([world.run({ outdatedSince: world.time.now().toISOString() })]);
    await world.read([world.run({ state: 'needsMe' })]);

    expect(world.shown).toEqual([]);
  });

  it('notices a new run that waits at once, but not an old one that came into view', async () => {
    const old = new Date(world.time.now().getTime() - 60 * 60_000).toISOString();
    await world.read([]);
    await world.read([
      world.run({ state: 'needsMe' }),
      world.other({ state: 'needsMe', updatedAt: old }),
    ]);

    expect(world.shown).toMatchObject([{ agentRun: { work: HERMES_REF } }]);
  });

  it('tells a second request from the same one and from one it did not know', async () => {
    const asks = (event: string | null) =>
      world.run({ state: 'needsMe', events: event === null ? null : [event] });
    await world.read([world.run()]);
    await world.read([asks(null)]);
    await world.read([asks('request:1')]);
    await world.read([asks('request:1')]);
    expect(world.shown).toHaveLength(1);

    await world.read([asks('request:2')]);
    await world.read([asks('request:2')]);
    expect(world.shown).toHaveLength(2);
  });

  it('notices a retry that failed between two readings, each failure once', async () => {
    const fails = (id: string) => world.run({ id, state: 'failed', events: [`run:${id}`] });
    await world.read([world.run({ id: 'a' })]);
    await world.read([fails('a')]);
    await world.read([fails('a')]);
    expect(world.shown).toHaveLength(1);

    await world.read([fails('b')]);
    await world.read([fails('b')]);
    expect(world.shown).toMatchObject([
      { agentRun: { run: 'hermes:a' } },
      { agentRun: { run: 'hermes:b' } },
    ]);

    await world.read([world.run({ id: 'c' })]);
    await world.read([fails('b')]);
    expect(world.shown).toHaveLength(2);
  });

  it('points at the new request among those of one task', async () => {
    const asks = (id: string, updatedAt: string) =>
      world.run({
        source: 'paperclip',
        id,
        work: PAPERCLIP_REF,
        state: 'needsMe',
        events: [`interaction:${id}`],
        updatedAt,
      });
    const older = asks('karta-1', '2026-11-15T07:00:00.000Z');
    await world.read([older], { source: 'paperclip' });
    await world.read([older, asks('karta-2', '2026-11-15T06:00:00.000Z')], { source: 'paperclip' });

    expect(world.shown).toMatchObject([{ agentRun: { run: 'paperclip:karta-2' } }]);
  });

  it('tells a request that came while another one is being prepared, not an old one', async () => {
    const asks = (...events: string[]) => world.run({ state: 'needsMe', events });
    await world.read([asks('request:1')]);
    world.publish([asks('request:1', 'request:2')]);
    world.publish([asks('request:3', 'request:2', 'request:1')]);
    await world.read([asks('request:3')]);
    expect(world.shown).toMatchObject([{ title: 'Hermes · Čaká na teba' }]);

    await world.read([asks('request:1', 'request:3')]);
    expect(world.shown).toHaveLength(1);
  });

  it('says a request that came back after it was dropped unseen', async () => {
    const asking = world.run({ state: 'needsMe', events: ['request:1'] });
    await world.read([world.run()]);
    world.publish([asking]);
    await world.read([world.run()]);
    expect(world.shown).toEqual([]);

    await world.read([asking]);
    expect(world.shown).toHaveLength(1);
  });

  it('takes one task listed twice for one', async () => {
    const task = (id: string, state: AgentRun['state']) =>
      world.run({ source: 'paperclip', id, state, work: PAPERCLIP_REF });
    const snapshot = { source: 'paperclip' } as const;
    await world.read([task('firma/run/1', 'working')], snapshot);
    await world.read([task('firma/run/1', 'needsMe')], snapshot);
    await world.read([task('firma/card/1', 'needsMe')], snapshot);

    expect(world.shown).toHaveLength(1);
  });

  it('waits for a verified ending before it says that work is done', async () => {
    world.settings.agentNotifications = { ...defaultAgentNotifications(), done: true };
    const ended = (ending: AgentRun['ending']) => world.run({ state: 'done', ending });
    await world.read([world.run()]);
    await world.read([ended(null)]);
    await world.read([ended('unverified')]);
    expect(world.shown).toEqual([]);

    await world.read([ended('idle')]);
    await world.read([ended('idle')]);
    expect(world.shown).toMatchObject([{ title: 'Hermes · Hotové' }]);

    await world.read([world.run()]);
    await world.read([ended('unverified')]);
    await world.read([world.run({ state: 'failed', events: ['turn:1'] })]);
    expect(world.shown.map(({ title }) => title)).toEqual(['Hermes · Hotové', 'Hermes · Zlyhalo']);
  });

  describe('with an ending that is not verified yet', () => {
    const MINUTE_MS = 60_000;
    const unverified = () => world.run({ state: 'done', ending: 'unverified' });
    const finished = () => world.run({ state: 'done', ending: 'idle' });
    const failed = (event?: string) =>
      world.run({ state: 'failed', events: event === undefined ? null : [event] });

    beforeEach(() => {
      world.settings.agentNotifications = { ...defaultAgentNotifications(), done: true };
    });

    it.each([
      ['finished', () => finished(), 'Hermes · Hotové'],
      ['failed', () => failed('turn:1'), 'Hermes · Zlyhalo'],
    ])('tells within ten minutes that the work %s', async (_name, result, title) => {
      await world.read([world.run()]);
      await world.read([unverified()]);
      await world.time.advance(9 * MINUTE_MS);
      await world.read([unverified()]);
      await world.read([result()]);

      expect(world.shown).toMatchObject([{ title }]);
    });

    it.each([
      ['finished', () => finished()],
      ['failed', () => failed('turn:1')],
    ])('stays quiet about work that %s and was verified too late', async (_name, result) => {
      await world.read([world.run()]);
      await world.read([unverified()]);
      await world.time.advance(10 * MINUTE_MS);
      await world.read([result()]);
      expect(world.shown).toEqual([]);

      await world.read([world.run()]);
      await world.read([failed('turn:2')]);
      expect(world.shown).toMatchObject([{ title: 'Hermes · Zlyhalo' }]);
    });

    it('stays quiet about an old failure verified only after the first reading', async () => {
      await world.read([unverified()]);
      await world.read([failed('turn:1')]);

      expect(world.shown).toEqual([]);
    });

    it('says a failure once when its ending could not be read for a moment', async () => {
      await world.read([world.run()]);
      await world.read([failed()]);
      await world.read([unverified()]);
      await world.read([failed()]);

      expect(world.shown).toHaveLength(1);
    });

    it('says a new request after it', async () => {
      const asking = () => world.run({ state: 'needsMe' });
      await world.read([world.run()]);
      await world.read([asking()]);
      await world.read([unverified()]);
      await world.read([asking()]);

      expect(world.shown).toHaveLength(2);
    });
  });
});
