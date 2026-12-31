import { readFile } from 'node:fs/promises';
import { AGENT_ID } from '@relay/agent-overview/testing';
import type { AgentOverviewEvent } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AgentOverviewWorld, expectOk } from './support/agent-overview-world';

describe('agent overview over IPC', () => {
  let world: AgentOverviewWorld;

  const configurePaperclip = () =>
    world.bridge.invoke('local.agents.configure', {
      source: 'paperclip',
      config: { connection: { kind: 'direct', baseUrl: world.paperclip.url }, webUrl: null },
    });

  beforeEach(async () => {
    world = await AgentOverviewWorld.start();
    const now = new Date().toISOString();
    world.t3.environments.set('env-own', {
      label: 'own',
      status: 'reachable',
      threads: [{ threadId: 'thread-1', title: 'Oprava', status: 'running', updatedAt: now }],
    });
    world.paperclip.live = [
      { id: 'run-1', agentId: AGENT_ID, agentName: 'Robin', status: 'running', createdAt: now },
    ];
  });

  afterEach(async () => {
    await world.close();
  });

  it('stays silent and refuses changes while every agent source is hidden', async () => {
    await world.turn(false);
    expect(await configurePaperclip()).toMatchObject({
      ok: false,
      error: { message: 'Všetky zdroje agentov sú v Relay skryté.' },
    });
    expect(world.paperclip.requests).toEqual([]);
  });

  it('reads a configured source and keeps the configuration after a restart', async () => {
    expect(await world.statuses()).toEqual({
      t3: 'notConfigured',
      hermes: 'notConfigured',
      paperclip: 'notConfigured',
    });
    expectOk(await configurePaperclip());
    expect(await world.statuses()).toMatchObject({ paperclip: 'ok', t3: 'notConfigured' });

    await world.restart();
    expect(await world.statuses()).toMatchObject({ paperclip: 'ok' });
  });

  it('signs in to T3 Code with a pairing code and keeps the token out of plain files', async () => {
    await world.turn(true);
    await world.configure(world.configChange('t3', 'Linux'));
    expect(await world.statuses()).toMatchObject({ t3: 'signInRequired' });

    const setup = expectOk(
      await world.bridge.invoke('local.agents.signIn', {
        source: 't3',
        pairingCode: world.t3.pairingCode,
      }),
    );
    expect(setup.signIn.t3.status).toBe('signedIn');
    expect(JSON.stringify(setup)).not.toContain(world.t3.token);
    expect(await world.statuses()).toMatchObject({ t3: 'ok' });
    expect(await readFile(world.dir.file('agent-overview.json'), 'utf8')).not.toContain(
      world.t3.token,
    );
    expect(JSON.stringify(world.harness.logs.records)).not.toContain(world.t3.token);

    const signedOut = expectOk(await world.bridge.invoke('local.agents.signOut', { source: 't3' }));
    expect(signedOut.signIn.t3).toEqual({ status: 'signedOut', expiresAt: null });
    expect(world.t3.oauthCalls.at(-1)).toBe('revoke');
    expect(await world.statuses()).toMatchObject({ t3: 'signInRequired' });
  });

  it('explains a refused pairing code', async () => {
    await world.turn(true);
    await world.configure(world.configChange('t3', 'Linux'));
    const result = await world.bridge.invoke('local.agents.signIn', {
      source: 't3',
      pairingCode: 'wrong',
    });
    expect(result).toMatchObject({
      ok: false,
      error: { message: 'Párovací kód neplatí alebo už bol použitý.' },
    });
  });

  it('signs in to Hermes through the browser', async () => {
    world.hermes.profiles.set('work', {
      active: [{ id: 's-1', title: 'Otázka', status: 'waiting', started_at: Date.now() / 1000 }],
    });
    await world.turn(true);
    expectOk(
      await world.bridge.invoke('local.agents.configure', {
        source: 'hermes',
        config: { baseUrl: world.hermes.url, signInProvider: 'sample' },
      }),
    );
    const setup = expectOk(await world.bridge.invoke('local.agents.signIn', { source: 'hermes' }));
    expect(setup.signIn.hermes.status).toBe('signedIn');
    const overview = expectOk(await world.bridge.invoke('local.agents.refresh'));
    expect(overview.find(({ source }) => source === 'hermes')).toMatchObject({
      status: 'ok',
      runs: [{ title: 'Otázka', state: 'needsMe' }],
    });
  });

  it('streams each source to an open screen even when another one is down', async () => {
    await world.turn(true);
    await world.configure(world.configChange('t3', 'Linux'));
    expectOk(await configurePaperclip());
    expect(await world.statuses()).toMatchObject({ paperclip: 'ok' });
    world.paperclip.status = 500;
    expectOk(
      await world.bridge.invoke('local.agents.signIn', {
        source: 't3',
        pairingCode: world.t3.pairingCode,
      }),
    );
    const events: AgentOverviewEvent[] = [];
    const close = world.bridge.subscribe('local.agents.view', {
      onEvent: (event) => events.push(event),
    });
    await vi.waitFor(() => {
      const latest = new Map(
        events.flatMap((event) =>
          event.type === 'source.changed' ? [[event.snapshot.source, event.snapshot]] : [],
        ),
      );
      expect(latest.get('t3')).toMatchObject({ status: 'ok', runs: [{ title: 'Oprava' }] });
      const paperclip = latest.get('paperclip');
      expect(paperclip?.status).toBe('offline');
      expect(paperclip?.runs.map(({ outdatedSince }) => typeof outdatedSince)).toEqual(['string']);
    });
    close();
  });
});
