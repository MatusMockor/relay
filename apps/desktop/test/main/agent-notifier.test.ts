import { EventHub } from '@relay/local-runtime';
import {
  type AgentOverviewEvent,
  type AgentRun,
  type AgentSourceSnapshot,
  defaultAgentNotifications,
  NO_RUN_FACTS,
  type SourceKey,
} from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { AgentNotifier, JOIN_MS } from '../../src/main/native/agents/agent-notifier';
import type { MailNotification } from '../../src/main/native/new-mail-notifier';
import { NotificationPause } from '../../src/main/native/notification-pause';
import { PausableNotificationPresenter } from '../../src/main/native/pausable-notification-presenter';
import { ManualTime } from './support/manual-time';
import { createTestLogger } from './support/memory-log-sink';
import { HERMES_REF, PAPERCLIP_REF } from './support/stub-agent-work';

describe('notifications about agents', () => {
  let time: ManualTime;
  let changes: EventHub<AgentOverviewEvent>;
  let shown: MailNotification[];
  let pause: NotificationPause;
  let settings: {
    agentNotifications: ReturnType<typeof defaultAgentNotifications>;
    hiddenSources: SourceKey[];
  };
  let readKeys: string[];
  let notifier: AgentNotifier;

  const run = (input: Partial<AgentRun> = {}): AgentRun => ({
    ...NO_RUN_FACTS,
    source: 'hermes',
    id: 'default/session-1',
    title: 'Prehľad úloh',
    state: 'working',
    project: 'Hlavný profil',
    machine: null,
    url: null,
    updatedAt: time.now().toISOString(),
    detail: null,
    work: HERMES_REF,
    ...input,
  });

  const other = (input: Partial<AgentRun> = {}): AgentRun =>
    run({ id: 'default/session-2', work: { ...HERMES_REF, sessionId: 'session-2' }, ...input });

  const publish = (runs: AgentRun[], snapshot: Partial<AgentSourceSnapshot> = {}) => {
    changes.publish({
      type: 'source.changed',
      snapshot: {
        source: 'hermes',
        status: 'ok',
        detail: null,
        limited: false,
        checkedAt: time.now().toISOString(),
        runs,
        ...snapshot,
      },
    });
  };

  const read = async (runs: AgentRun[], snapshot: Partial<AgentSourceSnapshot> = {}) => {
    publish(runs, snapshot);
    await time.advance(15_000);
  };

  beforeEach(() => {
    time = new ManualTime();
    changes = new EventHub();
    shown = [];
    pause = new NotificationPause(time, time);
    settings = { agentNotifications: defaultAgentNotifications(), hiddenSources: [] };
    readKeys = [];
    notifier = new AgentNotifier({
      changes,
      settings: () => Promise.resolve(settings),
      isRead: ({ id }) => readKeys.includes(id),
      presenter: new PausableNotificationPresenter(
        { show: (notification) => shown.push(notification) },
        pause,
      ),
      timers: time,
      logger: createTestLogger().logger,
    });
    notifier.start();
  });

  it('says once which run started to wait and for what, never the question itself', async () => {
    const asking = run({
      state: 'needsMe',
      need: { kind: 'permission', text: 'rm -rf tajny-priecinok', expiresAt: null },
    });
    await read([run()]);
    await read([asking]);
    await read([asking]);

    expect(shown).toEqual([
      {
        title: 'Hermes · Povolenie',
        body: 'Hlavný profil',
        threadId: null,
        agentRun: { run: 'hermes:default/session-1', work: HERMES_REF },
      },
    ]);
  });

  it('shows the place instead of a title made of a message', async () => {
    await read([run()]);
    await read([run({ title: 'RUN[rm -rf /tmp/skuska]', state: 'needsMe' })]);

    expect(shown).toMatchObject([{ title: 'Hermes · Čaká na teba', body: 'Hlavný profil' }]);
  });

  it('names the computer of a T3 Code thread without a known project', async () => {
    const thread = { source: 't3', work: null, project: null, machine: 'Linux' } as const;
    await read([run(thread)], { source: 't3' });
    await read([run({ ...thread, state: 'failed' })], { source: 't3' });

    expect(shown).toMatchObject([{ title: 'T3 Code · Zlyhalo', body: 'Linux' }]);
  });

  it('names a Paperclip task', async () => {
    const task = { source: 'paperclip', work: PAPERCLIP_REF, name: 'Cenník na jar' } as const;
    await read([run(task)], { source: 'paperclip' });
    await read([run({ ...task, state: 'failed' })], { source: 'paperclip' });

    expect(shown).toMatchObject([{ title: 'Paperclip · Zlyhalo', body: 'Cenník na jar' }]);
  });

  it('is quiet on the first reading, after an outage and after connecting again', async () => {
    const asking = run({ state: 'needsMe' });
    await read([asking]);
    await read([], { status: 'offline' });
    await read([asking, other({ state: 'failed' })]);
    changes.publish({ type: 'source.removed', source: 'hermes' });
    await read([asking, other({ state: 'needsMe' })]);

    expect(shown).toEqual([]);
  });

  it('is quiet about a part of a source that was not read for a while', async () => {
    await read([run({ outdatedSince: time.now().toISOString() })]);
    await read([run({ state: 'needsMe' })]);

    expect(shown).toEqual([]);
  });

  it('notices a new run that waits at once, but not an old one that came into view', async () => {
    const old = new Date(time.now().getTime() - 60 * 60_000).toISOString();
    await read([]);
    await read([run({ state: 'needsMe' }), other({ state: 'needsMe', updatedAt: old })]);

    expect(shown).toMatchObject([{ agentRun: { work: HERMES_REF } }]);
  });

  it('tells a second question from the same one and from one it did not know', async () => {
    const asks = (text: string | null) =>
      run({ state: 'needsMe', need: { kind: 'question', text, expiresAt: null } });
    await read([run()]);
    await read([asks(null)]);
    await read([asks('Ktorú farbu použiť?')]);
    expect(shown).toHaveLength(1);

    await read([asks('Koľko kusov objednať?')]);
    expect(shown).toHaveLength(2);
  });

  it('takes one task listed twice for one', async () => {
    const task = (id: string, state: AgentRun['state']) =>
      run({ source: 'paperclip', id, state, work: PAPERCLIP_REF });
    const snapshot = { source: 'paperclip' } as const;
    await read([task('firma/run/1', 'working')], snapshot);
    await read([task('firma/run/1', 'needsMe')], snapshot);
    await read([task('firma/card/1', 'needsMe')], snapshot);

    expect(shown).toHaveLength(1);
  });

  it('joins what comes within a short time and opens the list', async () => {
    await read([run(), other()]);
    publish([], { source: 'paperclip' });
    const task = run({ source: 'paperclip', id: 'firma/run/1', work: PAPERCLIP_REF });
    await read([run({ state: 'needsMe' }), other({ state: 'needsMe' })]);
    expect(shown).toMatchObject([{ title: 'Hermes', body: '2 čakajú na teba' }]);

    publish([{ ...task, state: 'needsMe' }], { source: 'paperclip' });
    await time.advance(JOIN_MS - 1);
    await read([run({ state: 'failed' }), other({ state: 'needsMe' })]);
    expect(shown[1]).toEqual({
      title: 'Agenti',
      body: '1 čaká na teba, 1 zlyhalo',
      threadId: null,
      agentRun: { run: null, work: null },
    });
  });

  it('drops what was settled before it could be shown', async () => {
    await read([run()]);
    publish([run({ state: 'needsMe' })]);
    await read([run()]);

    expect(shown).toEqual([]);
  });

  it('leaves out the run the owner is reading', async () => {
    readKeys = ['default/session-1'];
    await read([run(), other()]);
    await read([run({ state: 'needsMe' }), other({ state: 'needsMe' })]);

    expect(shown).toMatchObject([{ agentRun: { run: 'hermes:default/session-2' } }]);
  });

  it('follows the switches, muted and hidden sources and the pause', async () => {
    const change = async () => {
      await read([run()]);
      await read([run({ state: 'needsMe' })]);
    };
    settings.agentNotifications = { ...defaultAgentNotifications(), waiting: false };
    await change();
    settings.agentNotifications = { ...defaultAgentNotifications(), muted: ['hermes'] };
    await change();
    settings.agentNotifications = defaultAgentNotifications();
    settings.hiddenSources = ['hermes'];
    await change();
    settings.hiddenSources = [];
    pause.pause('indefinite');
    await change();
    expect(shown).toEqual([]);

    pause.resume();
    await change();
    expect(shown).toHaveLength(1);
  });

  it('reports finished work only when asked and never what the owner stopped', async () => {
    await read([run(), other()]);
    await read([run({ state: 'done', ending: 'finished' }), other()]);
    expect(shown).toEqual([]);

    settings.agentNotifications = { ...defaultAgentNotifications(), done: true };
    await read([run(), other()]);
    await read([
      run({ state: 'done', ending: 'finished' }),
      other({ state: 'done', ending: 'stopped' }),
    ]);
    expect(shown).toMatchObject([{ title: 'Hermes · Hotové', body: 'Hlavný profil' }]);
  });

  it('shows nothing after it was stopped', async () => {
    await read([run()]);
    publish([run({ state: 'needsMe' })]);
    notifier.stop();
    await time.advance(JOIN_MS);

    expect(shown).toEqual([]);
  });
});
