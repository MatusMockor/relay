import { writeFile } from 'node:fs/promises';
import type { AgentOverviewEvent, SignInAgentSource } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AgentOverviewWorld, expectOk } from './support/agent-overview-world';

const TOKEN_PATHS: Readonly<Record<SignInAgentSource, string>> = {
  t3: '/oauth/mcp/token',
  hermes: '/auth/native/token',
};

const DISABLED = { ok: false, error: { message: 'Všetky zdroje agentov sú v Relay skryté.' } };

describe('agent overview lifecycle over IPC', () => {
  let world: AgentOverviewWorld;

  beforeEach(async () => {
    world = await AgentOverviewWorld.start();
  });

  afterEach(async () => {
    await world.close();
  });

  const interruptions = {
    'hiding the agent sources': async () => {
      await world.turn(false);
    },
    'hiding only this source': async (source: SignInAgentSource) => {
      await world.hide([source]);
    },
    'signing out': async (source: SignInAgentSource) => {
      expectOk(await world.bridge.invoke('local.agents.signOut', { source }));
    },
    'removing the source': async (source: SignInAgentSource) => {
      await world.configure({ source, config: null });
    },
    'changing the source': async (source: SignInAgentSource) => {
      await world.configure(world.configChange(source, 'other'));
    },
  };
  const interruptedSignIns = (['t3', 'hermes'] as const).flatMap((source) =>
    (Object.keys(interruptions) as (keyof typeof interruptions)[]).map(
      (interruption) => [source, interruption] as const,
    ),
  );

  it.each(interruptedSignIns)(
    'saves nothing when the %s sign-in is interrupted by %s',
    async (source, interruption) => {
      await world.turn(true);
      await world.configure(world.configChange(source));
      const hold = world[source].holds.hold(TOKEN_PATHS[source]);
      const signIn = world.signIn(source);
      await hold.reached;

      await interruptions[interruption](source);
      hold.release();

      expect(await signIn).toMatchObject({
        ok: false,
        error: { message: 'Prihlásenie bolo zrušené.' },
      });
      await world.turn(true);
      await world.configure(world.configChange(source));
      expect(await world.signInStatus(source)).toBe('signedOut');
      await world.restart();
      expect(await world.signInStatus(source)).toBe('signedOut');
    },
  );

  it.each(
    (['t3', 'hermes'] as const).flatMap((source) =>
      (['signedOut', 'signedIn'] as const).map((before) => [source, before] as const),
    ),
  )('returns %s to %s when it is hidden while the sign-in is written', async (source, before) => {
    await world.turn(true);
    await world.configure(world.configChange(source));
    if (before === 'signedIn') {
      expectOk(await world.signIn(source));
    }
    const original = world.swapToken(source, 'cancelled-token');
    const hold = world[source].holds.hold(TOKEN_PATHS[source]);
    const signIn = world.signIn(source);
    await hold.reached;
    const write = world.cipher.holdNextWrite();
    hold.release();
    await write.reached;

    await world.hide([source]);
    write.release();

    expect(await signIn).toMatchObject({
      ok: false,
      error: { message: 'Prihlásenie bolo zrušené.' },
    });
    world.swapToken(source, original);
    await world.restart();
    await world.turn(true);
    expect(await world.signInStatus(source)).toBe(before);
    expect(await world.statuses()).toMatchObject({
      [source]: before === 'signedIn' ? 'ok' : 'signInRequired',
    });
  });

  it.each([
    ['t3', 'hermes'],
    ['hermes', 't3'],
  ] as const)('finishes the %s sign-in when %s is hidden meanwhile', async (source, hidden) => {
    await world.turn(true);
    await world.configure(world.configChange(source));
    const hold = world[source].holds.hold(TOKEN_PATHS[source]);
    const signIn = world.signIn(source);
    await hold.reached;

    await world.hide([hidden]);
    hold.release();

    expect(expectOk(await signIn).signIn[source].status).toBe('signedIn');
  });

  it.each(['t3', 'hermes'] as const)(
    'refuses to sign in to %s while it is hidden',
    async (source) => {
      await world.turn(true);
      await world.configure(world.configChange(source));
      await world.hide([source]);

      expect(await world.signIn(source)).toMatchObject({
        ok: false,
        error: { message: 'Tento zdroj je v Relay skrytý.' },
      });
      expect(await world.signInStatus(source)).toBe('signedOut');
    },
  );

  it('answers nothing while every agent source is hidden', async () => {
    await world.turn(false);
    expect(
      await Promise.all([
        world.bridge.invoke('local.agents.setup'),
        world.bridge.invoke('local.agents.snapshot'),
        world.bridge.invoke('local.agents.refresh'),
        world.bridge.invoke('local.agents.signOut', { source: 't3' }),
        world.signIn('t3'),
      ]),
    ).toMatchObject([DISABLED, DISABLED, DISABLED, DISABLED, DISABLED]);

    const errors = await Promise.all(
      (['local.agents.view', 'local.agents.events'] as const).map(
        (channel) =>
          new Promise<string>((resolve) => {
            world.bridge.subscribe(channel, {
              onEvent: () => undefined,
              onError: ({ message }) => {
                resolve(message);
              },
            });
          }),
      ),
    );
    expect(errors).toEqual([DISABLED.error.message, DISABLED.error.message]);
  });

  it('tells only which hidden agent sources are set up', async () => {
    await world.turn(true);
    await world.configure(world.configChange('t3'));
    await world.configure(world.configChange('hermes'));
    expectOk(await world.signIn('t3'));
    await world.turn(false);

    expect(expectOk(await world.bridge.invoke('local.sources.setUp'))).toEqual(['t3']);
  });

  it.each(['local.agents.view', 'local.agents.events'] as const)(
    'ends %s once the agent sources are hidden',
    async (channel) => {
      await world.turn(true);
      await world.statuses();
      const events: AgentOverviewEvent[] = [];
      const ended = new Promise<void>((resolve) => {
        world.bridge.subscribe(channel, {
          onEvent: (event) => events.push(event),
          onEnd: resolve,
        });
      });
      await expect.poll(() => events.length).toBeGreaterThan(0);

      await world.turn(false);
      await ended;

      expect(events.at(-1)).toEqual({ type: 'reset' });
      const received = events.length;
      await world.turn(true);
      await world.statuses();
      expect(events).toHaveLength(received);
    },
  );

  it('opens the settings and saves a source right after it is shown', async () => {
    const [enabled, setup, configured] = await Promise.all([
      world.bridge.invoke('settings.device.set', { hiddenSources: [] }),
      world.turn(true).then(() => world.setup()),
      world.turn(true).then(() => world.configure(world.configChange('t3'))),
    ]);
    expectOk(enabled);
    expect(setup.signIn.t3.status).toBe('signedOut');
    expect(configured.config.t3?.mcpUrl).toBe(world.t3.mcpUrl);
  });

  it.each(['t3', 'hermes'] as const)(
    'offers a new %s sign-in once it is refused',
    async (source) => {
      await world.turn(true);
      await world.configure(world.configChange(source));
      expect(expectOk(await world.signIn(source)).signIn[source].status).toBe('signedIn');

      expect(await world.statuses()).toMatchObject({ [source]: 'ok' });

      world.t3.token = 'replaced';
      world.hermes.accessToken = 'replaced';
      world.hermes.refreshToken = 'replaced';
      expect(await world.statuses()).toMatchObject({ [source]: 'signInRequired' });
      expect(await world.signInStatus(source)).toBe('expired');

      expect(expectOk(await world.signIn(source)).signIn[source].status).toBe('signedIn');
      expect(await world.statuses()).toMatchObject({ [source]: 'ok' });
    },
  );

  it('keeps rotated Hermes tokens when the agent sources are hidden meanwhile', async () => {
    await world.turn(true);
    await world.configure(world.configChange('hermes'));
    expectOk(await world.signIn('hermes'));
    await world.statuses();
    world.hermes.accessToken = 'expired-on-server';
    const hold = world.hermes.holds.hold('/auth/native/refresh');
    const reading = world.bridge.invoke('local.agents.refresh');
    await hold.reached;

    await world.turn(false);
    await reading;
    hold.release();
    await world.turn(true);

    await expect.poll(() => world.statuses()).toMatchObject({ hermes: 'ok' });
    expect(world.hermes.paths.filter((path) => path.endsWith('/refresh'))).toHaveLength(1);
  });

  it('forgets Hermes for good when signing out during a renewal', async () => {
    await world.turn(true);
    await world.configure(world.configChange('hermes'));
    expectOk(await world.signIn('hermes'));
    await world.statuses();
    world.hermes.accessToken = 'expired-on-server';
    const hold = world.hermes.holds.hold('/auth/native/refresh');
    const reading = world.bridge.invoke('local.agents.refresh');
    await hold.reached;

    expectOk(await world.bridge.invoke('local.agents.signOut', { source: 'hermes' }));
    hold.release();
    await reading;

    expect(await world.signInStatus('hermes')).toBe('signedOut');
    expect(await world.statuses()).toMatchObject({ hermes: 'signInRequired' });
  });

  it('drops only the source whose stored settings are no longer valid', async () => {
    await world.turn(true);
    const { config } = await world.configure(world.configChange('t3'));
    const paperclip = {
      connection: { kind: 'direct', baseUrl: 'https://paperclip.example.test/ACM' },
      webUrl: null,
    };
    await world.restart(() =>
      writeFile(world.dir.file('agent-overview.json'), JSON.stringify({ ...config, paperclip })),
    );

    expect((await world.setup()).config).toEqual({ ...config, paperclip: null });
  });
});
