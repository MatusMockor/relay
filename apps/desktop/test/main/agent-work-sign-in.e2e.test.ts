import type { AgentSourceSnapshot, AgentWorkEvent, AgentWorkRef } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AgentOverviewWorld, expectOk } from './support/agent-overview-world';

const LIVE: AgentWorkRef = { source: 'hermes', profile: 'work', sessionId: 'live' };

describe('an expired sign-in to Hermes', () => {
  let world: AgentOverviewWorld;
  let statuses: AgentSourceSnapshot['status'][];

  beforeEach(async () => {
    world = await AgentOverviewWorld.start();
    await world.hide(['t3', 'paperclip']);
    await world.configure(world.configChange('hermes'));
    expectOk(await world.signIn('hermes'));
    world.hermes.gateway.add({
      id: 'live',
      profile: 'work',
      isLive: true,
      rows: [{ role: 'user', text: 'Začni' }],
    });
    await expect.poll(async () => (await world.statuses()).hermes).toBe('ok');
    statuses = [];
    world.bridge.subscribe('local.agents.events', {
      onEvent: (event) => {
        if (event.type === 'source.changed') {
          statuses.push(event.snapshot.status);
        }
      },
    });
  });

  afterEach(async () => {
    await world.close();
  });

  const watch = () => {
    const events: AgentWorkEvent[] = [];
    world.bridge.subscribe(
      'local.agentWork.watch',
      { onEvent: (event) => events.push(event) },
      LIVE,
    );
    const types = () => events.map(({ type }) => type);
    return { events, types };
  };

  const expire = () => {
    world.hermes.accessToken = 'renewed-elsewhere';
    world.hermes.refreshToken = 'renewed-elsewhere';
  };

  const refused = async () => {
    await expect.poll(() => statuses.at(-1), { timeout: 3_000 }).toBe('signInRequired');
    expect(await world.signInStatus('hermes')).toBe('expired');
  };

  it('shows in the settings at once and the open run recovers after the sign-in', async () => {
    const open = watch();
    await expect.poll(open.types).toContain('detail');
    expire();
    world.hermes.drop();
    await expect
      .poll(() => open.events, { timeout: 3_000 })
      .toContainEqual(
        expect.objectContaining({
          type: 'problem',
          problem: expect.objectContaining({ code: 'signInRequired' }) as unknown,
        }),
      );
    expect(await world.signInStatus('hermes')).toBe('expired');
    await refused();

    const before = open.events.length;
    expect(expectOk(await world.signIn('hermes')).signIn.hermes.status).toBe('signedIn');
    await expect
      .poll(() => open.types().slice(before), { timeout: 3_000 })
      .toEqual(['recovered', 'detail']);
    await expect.poll(() => statuses.at(-1)).toBe('ok');
    expect(await world.signInStatus('hermes')).toBe('signedIn');
  });

  let hermesKey = '';

  beforeEach(async () => {
    const targets = expectOk(await world.bridge.invoke('local.agentWork.targets'));
    hermesKey = targets.sourceKeys?.hermes ?? '';
  });

  it.each([
    ['a read', () => world.bridge.invoke('local.agentWork.targets')],
    [
      'an act',
      () =>
        world.bridge.invoke('local.agentWork.start', {
          work: { source: 'hermes', profile: 'work', text: 'Zhrň podklady.', files: [] },
          requestKey: '7d1f0a52-58c2-4a0b-9d3b-0a4f6f0f1a11',
          sourceKey: hermesKey,
        }),
    ],
  ])('shows in the settings when %s finds it', async (_what, ask) => {
    expire();
    await ask();
    expect(await world.signInStatus('hermes')).toBe('expired');
    await refused();
  });

  it('shows in the open run when the overview finds it', async () => {
    const open = watch();
    await expect.poll(open.types).toContain('detail');
    expire();
    expect(await world.statuses()).toMatchObject({ hermes: 'signInRequired' });
    await expect.poll(open.types, { timeout: 3_000 }).toContain('problem');
  });
});
