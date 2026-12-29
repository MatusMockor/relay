import { readFile } from 'node:fs/promises';
import { AGENT_ID, HermesStub, PaperclipStub, T3Stub } from '@relay/agent-overview/testing';
import type { AgentOverviewEvent } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AesTestCipher } from './support/aes-test-cipher';
import { type LocalRuntimeHarness, startLocalRuntime } from './support/local-runtime-harness';
import { createTempDir, type TempDir } from './support/temp-dir';

const expectOk = <T>(result: { ok: true; data: T } | { ok: false; error: unknown }): T => {
  expect(result).toMatchObject({ ok: true });
  return (result as { ok: true; data: T }).data;
};

describe('agent overview over IPC', () => {
  let dir: TempDir;
  let harness: LocalRuntimeHarness;
  let t3: T3Stub;
  let hermes: HermesStub;
  let paperclip: PaperclipStub;
  const cipher = new AesTestCipher();

  const start = async () => {
    harness = startLocalRuntime(dir, { cipher });
    await harness.runtime.start();
  };

  const enable = async () => {
    expectOk(
      await harness.bridge.invoke('settings.device.set', {
        features: { agentOverview: true },
      }),
    );
  };

  const configureT3 = () =>
    harness.bridge.invoke('local.agents.configure', {
      source: 't3',
      config: { mcpUrl: t3.mcpUrl, webUrl: 'https://t3.example.test', machineName: 'Linux' },
    });

  const configurePaperclip = () =>
    harness.bridge.invoke('local.agents.configure', {
      source: 'paperclip',
      config: { connection: { kind: 'direct', baseUrl: paperclip.url }, webUrl: null },
    });

  const statuses = async () => {
    const overview = expectOk(await harness.bridge.invoke('local.agents.refresh'));
    return Object.fromEntries(overview.map(({ source, status }) => [source, status]));
  };

  beforeEach(async () => {
    dir = await createTempDir();
    t3 = await new T3Stub().start();
    hermes = await new HermesStub().start();
    paperclip = await new PaperclipStub().start();
    const now = new Date().toISOString();
    t3.environments.set('env-own', {
      label: 'own',
      status: 'reachable',
      threads: [{ threadId: 'thread-1', title: 'Oprava', status: 'running', updatedAt: now }],
    });
    paperclip.live = [
      { id: 'run-1', agentId: AGENT_ID, agentName: 'Robin', status: 'running', createdAt: now },
    ];
    await start();
  });

  afterEach(async () => {
    await harness.close();
    await Promise.all([t3.stop(), hermes.stop(), paperclip.stop()]);
    await dir.remove();
  });

  it('stays silent and refuses changes while the feature is off', async () => {
    expect(await configurePaperclip()).toMatchObject({
      ok: false,
      error: { message: 'Prehľad agentov je vypnutý.' },
    });
    expect(await statuses()).toEqual({});
    expect(paperclip.requests).toEqual([]);
  });

  it('reads a configured source and keeps the configuration after a restart', async () => {
    await enable();
    expect(await statuses()).toEqual({
      t3: 'notConfigured',
      hermes: 'notConfigured',
      paperclip: 'notConfigured',
    });
    expectOk(await configurePaperclip());
    expect(await statuses()).toMatchObject({ paperclip: 'ok', t3: 'notConfigured' });

    await harness.close();
    await start();
    expect(await statuses()).toMatchObject({ paperclip: 'ok' });
  });

  it('signs in to T3 Code with a pairing code and keeps the token out of plain files', async () => {
    await enable();
    expectOk(await configureT3());
    expect(await statuses()).toMatchObject({ t3: 'signInRequired' });

    const setup = expectOk(
      await harness.bridge.invoke('local.agents.signIn', {
        source: 't3',
        pairingCode: t3.pairingCode,
      }),
    );
    expect(setup.signIn.t3.signedIn).toBe(true);
    expect(JSON.stringify(setup)).not.toContain(t3.token);
    expect(await statuses()).toMatchObject({ t3: 'ok' });
    expect(await readFile(dir.file('agent-overview.json'), 'utf8')).not.toContain(t3.token);
    expect(JSON.stringify(harness.logs.records)).not.toContain(t3.token);

    const signedOut = expectOk(
      await harness.bridge.invoke('local.agents.signOut', { source: 't3' }),
    );
    expect(signedOut.signIn.t3).toEqual({ signedIn: false, expiresAt: null });
    expect(t3.oauthCalls.at(-1)).toBe('revoke');
    expect(await statuses()).toMatchObject({ t3: 'signInRequired' });
  });

  it('explains a refused pairing code', async () => {
    await enable();
    expectOk(await configureT3());
    const result = await harness.bridge.invoke('local.agents.signIn', {
      source: 't3',
      pairingCode: 'wrong',
    });
    expect(result).toMatchObject({
      ok: false,
      error: { message: 'Párovací kód neplatí alebo už bol použitý.' },
    });
  });

  it('signs in to Hermes through the browser', async () => {
    hermes.authorizationCode = 'auth-code-1';
    hermes.profiles.set('work', {
      active: [{ id: 's-1', title: 'Otázka', status: 'waiting', started_at: Date.now() / 1000 }],
    });
    await enable();
    expectOk(
      await harness.bridge.invoke('local.agents.configure', {
        source: 'hermes',
        config: { baseUrl: hermes.url, signInProvider: 'sample' },
      }),
    );
    const setup = expectOk(
      await harness.bridge.invoke('local.agents.signIn', { source: 'hermes' }),
    );
    expect(setup.signIn.hermes.signedIn).toBe(true);
    const overview = expectOk(await harness.bridge.invoke('local.agents.refresh'));
    expect(overview.find(({ source }) => source === 'hermes')).toMatchObject({
      status: 'ok',
      runs: [{ title: 'Otázka', state: 'needsMe' }],
    });
  });

  it('streams each source to an open screen even when another one is down', async () => {
    await enable();
    expectOk(await configureT3());
    expectOk(await configurePaperclip());
    paperclip.status = 500;
    expectOk(
      await harness.bridge.invoke('local.agents.signIn', {
        source: 't3',
        pairingCode: t3.pairingCode,
      }),
    );
    const events: AgentOverviewEvent[] = [];
    const close = harness.bridge.subscribe('local.agents.view', {
      onEvent: (event) => events.push(event),
    });
    await vi.waitFor(() => {
      const latest = new Map(
        events.flatMap((event) =>
          event.type === 'source.changed' ? [[event.snapshot.source, event.snapshot]] : [],
        ),
      );
      expect(latest.get('t3')).toMatchObject({ status: 'ok', runs: [{ title: 'Oprava' }] });
      expect(latest.get('paperclip')).toMatchObject({ status: 'offline', runs: [] });
    });
    close();
  });
});
