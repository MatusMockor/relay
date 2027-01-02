import { defaultAgentNotifications } from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { JOIN_MS } from '../../src/main/native/agents/agent-notifier';
import { AgentNotificationWorld } from './support/agent-notification-world';
import { HERMES_REF, PAPERCLIP_REF } from './support/stub-agent-work';

describe('notifications about agents', () => {
  let world: AgentNotificationWorld;

  beforeEach(() => {
    world = new AgentNotificationWorld();
  });

  it('says once which run started to wait and for what, never the question itself', async () => {
    const asking = world.run({
      state: 'needsMe',
      need: { kind: 'permission', text: 'rm -rf tajny-priecinok', expiresAt: null },
    });
    await world.read([world.run()]);
    await world.read([asking]);
    await world.read([asking]);

    expect(world.shown).toEqual([
      {
        title: 'Hermes · Povolenie',
        body: 'Hlavný profil',
        threadId: null,
        agentRun: { run: 'hermes:default/session-1', work: HERMES_REF },
        agentSources: ['hermes'],
      },
    ]);
  });

  it('shows the place instead of a title made of a message', async () => {
    await world.read([world.run()]);
    await world.read([world.run({ title: 'RUN[rm -rf /tmp/skuska]', state: 'needsMe' })]);

    expect(world.shown).toMatchObject([{ title: 'Hermes · Čaká na teba', body: 'Hlavný profil' }]);
  });

  it('names the computer of a T3 Code thread without a known project', async () => {
    const thread = { source: 't3', work: null, project: null, machine: 'Linux' } as const;
    await world.read([world.run(thread)], { source: 't3' });
    await world.read([world.run({ ...thread, state: 'failed' })], { source: 't3' });

    expect(world.shown).toMatchObject([{ title: 'T3 Code · Zlyhalo', body: 'Linux' }]);
  });

  it('names a Paperclip task by its code, never by its title', async () => {
    const task = {
      source: 'paperclip',
      work: PAPERCLIP_REF,
      title: 'Začiatok zadania s heslom 1234',
      project: 'Acme Demo',
    } as const;
    await world.read([world.run({ ...task, code: 'ACM-22' })], { source: 'paperclip' });
    await world.read([world.run({ ...task, code: 'ACM-22', state: 'needsMe' })], {
      source: 'paperclip',
    });
    await world.read([world.run({ ...task, state: 'failed' })], { source: 'paperclip' });

    expect(world.shown).toMatchObject([
      { title: 'Paperclip · Čaká na teba', body: 'ACM-22 · Acme Demo' },
      { title: 'Paperclip · Zlyhalo', body: 'Acme Demo' },
    ]);
  });

  it('joins what comes within a short time and opens the list', async () => {
    await world.read([world.run(), world.other()]);
    world.publish([], { source: 'paperclip' });
    const task = world.run({ source: 'paperclip', id: 'firma/run/1', work: PAPERCLIP_REF });
    await world.read([world.run({ state: 'needsMe' }), world.other({ state: 'needsMe' })]);
    expect(world.shown).toMatchObject([
      { title: 'Hermes', body: '2 čakajú na teba', agentSources: ['hermes'] },
    ]);

    world.publish([{ ...task, state: 'needsMe' }], { source: 'paperclip' });
    await world.time.advance(JOIN_MS - 1);
    await world.read([world.run({ state: 'failed' }), world.other({ state: 'needsMe' })]);
    expect(world.shown[1]).toEqual({
      title: 'Agenti',
      body: '1 čaká na teba, 1 zlyhalo',
      threadId: null,
      agentRun: { run: null, work: null },
      agentSources: ['paperclip', 'hermes'],
    });
  });

  it('drops what was settled before it could be shown', async () => {
    await world.read([world.run()]);
    world.publish([world.run({ state: 'needsMe' })]);
    await world.read([world.run()]);

    expect(world.shown).toEqual([]);
  });

  it('leaves out the run the owner is reading', async () => {
    world.readKeys = ['default/session-1'];
    await world.read([world.run(), world.other()]);
    await world.read([world.run({ state: 'needsMe' }), world.other({ state: 'needsMe' })]);

    expect(world.shown).toMatchObject([{ agentRun: { run: 'hermes:default/session-2' } }]);
  });

  it('follows the switches, muted and hidden sources and the pause', async () => {
    const change = async () => {
      await world.read([world.run()]);
      await world.read([world.run({ state: 'needsMe' })]);
    };
    world.settings.agentNotifications = { ...defaultAgentNotifications(), waiting: false };
    await change();
    world.settings.agentNotifications = { ...defaultAgentNotifications(), muted: ['hermes'] };
    await change();
    world.settings.agentNotifications = defaultAgentNotifications();
    world.settings.hiddenSources = ['hermes'];
    await change();
    world.settings.hiddenSources = [];
    world.pause.pause('indefinite');
    await change();
    expect(world.shown).toEqual([]);

    world.pause.resume();
    await change();
    expect(world.shown).toHaveLength(1);
  });

  it('reports finished work only when asked and never what the owner stopped', async () => {
    await world.read([world.run(), world.other()]);
    await world.read([world.run({ state: 'done', ending: 'finished' }), world.other()]);
    expect(world.shown).toEqual([]);

    world.settings.agentNotifications = { ...defaultAgentNotifications(), done: true };
    await world.read([world.run(), world.other()]);
    await world.read([
      world.run({ state: 'done', ending: 'finished' }),
      world.other({ state: 'done', ending: 'stopped' }),
    ]);
    expect(world.shown).toMatchObject([{ title: 'Hermes · Hotové', body: 'Hlavný profil' }]);
  });

  it('withdraws what a removed source announced, also while it prepares a notification', async () => {
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    await world.read([world.run()]);
    world.readSettings = () => held.then(() => world.settings);
    await world.read([world.run({ state: 'needsMe' })]);
    world.changes.publish({ type: 'source.removed', source: 'hermes' });
    answer();
    await world.time.advance(JOIN_MS);

    expect(world.shown).toEqual([]);
    expect(world.withdrawn).toEqual(['hermes']);
  });

  it('shows nothing after it was stopped', async () => {
    await world.read([world.run()]);
    world.publish([world.run({ state: 'needsMe' })]);
    world.notifier.stop();
    await world.time.advance(JOIN_MS);

    expect(world.shown).toEqual([]);
  });
});
