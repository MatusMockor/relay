import { FakeT3Server } from '@relay/agent-launch/testing';
import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LauncherHarness, PAIRING_CODE, slackSource } from './support/launcher-harness';
import { createTempDir, type TempDir } from './support/temp-dir';

const DAY_MS = 24 * 60 * 60 * 1000;

let dir: TempDir;
let t3: FakeT3Server;
let harness: LauncherHarness;

beforeEach(async () => {
  dir = await createTempDir();
  t3 = await FakeT3Server.start();
  harness = new LauncherHarness(dir, t3);
  await harness.enable();
});

afterEach(async () => {
  await t3.stop();
  await dir.remove();
});

describe('launcher connection', () => {
  it('refuses every call while the feature is off and never contacts T3 Code', async () => {
    await harness.signIn();
    await harness.enable(false);
    const callsBefore = t3.state.calls.length;

    const results = await Promise.all([
      harness.request('local.launcher.connection'),
      harness.request('local.launcher.signIn', {
        serverUrl: t3.mcpUrl,
        pairingCode: PAIRING_CODE,
        allowEdits: false,
      }),
      harness.request('local.launcher.signOut'),
      harness.request('local.launcher.open', slackSource()),
      harness.request('local.launcher.options', { draftId: 'draft-1' }),
      harness.request('local.launcher.catalog', { environmentId: 'env-local', wanted: [] }),
      harness.request('local.launcher.refreshProjects', { environmentId: 'env-local' }),
      harness.request('local.launcher.addProject', {
        environmentId: 'env-local',
        workspaceRoot: '/work/new',
      }),
      harness.request('local.launcher.models'),
      harness.request('local.launcher.defaultModel'),
      harness.request('local.launcher.setDefaultModel', {
        instanceId: 'agent-1',
        driverKind: null,
        model: 'model-1',
      }),
      harness.request('local.launcher.refreshMachines'),
      harness.request('local.launcher.reconcile', { draftId: 'draft-1' }),
    ]);

    expect(results.map((result) => (result.ok ? 'ok' : result.error.code))).toEqual(
      results.map(() => 'forbidden'),
    );
    expect(t3.state.calls).toHaveLength(callsBefore);
  });

  it('signs in with a pairing code, keeps the session after a restart and shows its expiry', async () => {
    expect(await harness.call('local.launcher.connection')).toEqual({
      serverUrl: null,
      state: 'missing',
      expiresAt: null,
      allowsEdits: false,
    });

    const result = await harness.signIn({ allowEdits: true });
    harness.restart();

    const connection = {
      serverUrl: t3.mcpUrl,
      state: 'active',
      expiresAt: '2027-01-28T10:00:00.000Z',
      allowsEdits: true,
    };
    expect(result).toEqual({ status: 'signed-in', connection });
    expect(await harness.call('local.launcher.connection')).toEqual(connection);

    harness.clock.advance(26 * DAY_MS);
    expect((await harness.call('local.launcher.connection')).state).toBe('expiring');
    harness.clock.advance(5 * DAY_MS);
    expect((await harness.call('local.launcher.connection')).state).toBe('expired');
  });

  it('completes an address without a path and refuses one that would leak the code', async () => {
    const result = await harness.signIn({ serverUrl: t3.origin });
    const refused = await Promise.all(
      ['http://t3.example.test/mcp', 'https://a:b@t3.example.test', 'nezmysel'].map((serverUrl) =>
        harness.request('local.launcher.signIn', {
          serverUrl,
          pairingCode: PAIRING_CODE,
          allowEdits: false,
        }),
      ),
    );

    expect(result).toMatchObject({ connection: { serverUrl: t3.mcpUrl } });
    expect(refused.map(({ ok }) => ok)).toEqual([false, false, false]);
  });

  it('keeps the previous sign-in when a new one is refused or the server is gone', async () => {
    await harness.signIn();

    const refused = await harness.call('local.launcher.signIn', {
      serverUrl: t3.mcpUrl,
      pairingCode: 'NESPRAVNY',
      allowEdits: false,
    });
    await t3.stop();
    const unreachable = await harness.call('local.launcher.signIn', {
      serverUrl: t3.mcpUrl,
      pairingCode: PAIRING_CODE,
      allowEdits: false,
    });

    expect(refused).toEqual({ status: 'failed', reason: 'pairing-rejected' });
    expect(unreachable).toEqual({ status: 'failed', reason: 'unreachable' });
    expect((await harness.call('local.launcher.connection')).state).toBe('active');
  });

  it('never exposes the token to the renderer nor writes it in plain text', async () => {
    await harness.signIn();
    const [token = ''] = [...t3.state.sessions.keys()];

    const own = await harness.call('secure.get', { key: 't3-connection' });
    const foreign = await harness.request('secure.get', { key: 'launcher/t3-connection' });
    const connection = await harness.call('local.launcher.connection');

    expect(token).not.toBe('');
    expect(own).toEqual({ value: null });
    expect(foreign.ok).toBe(false);
    expect(JSON.stringify(connection)).not.toContain(token);
    expect(await readFile(dir.file('secrets.bin'), 'latin1')).not.toContain(token);
  });

  it('revokes the access on sign-out and keeps the address for the next sign-in', async () => {
    await harness.signIn();

    expect(await harness.call('local.launcher.signOut')).toEqual({
      revoked: true,
      connection: {
        serverUrl: t3.mcpUrl,
        state: 'missing',
        expiresAt: null,
        allowsEdits: false,
      },
    });
    expect(t3.state.sessions.size).toBe(0);
  });

  it('signs out locally and admits it when T3 Code could not revoke the access', async () => {
    await harness.signIn();
    await t3.stop();

    expect(await harness.call('local.launcher.signOut')).toMatchObject({
      revoked: false,
      connection: { state: 'missing' },
    });
  });

  it('revokes the replaced access after a new sign-in', async () => {
    await harness.signIn();
    const [first = ''] = [...t3.state.sessions.keys()];
    await harness.signIn({ allowEdits: true });

    await vi.waitFor(() => {
      expect(t3.state.sessions.has(first)).toBe(false);
    });
    expect(t3.state.sessions.size).toBe(1);
  });

  it.each([
    ['has no address', ({ resource: _resource, ...session }: Record<string, unknown>) => session],
    [
      'belongs to another address',
      (session: Record<string, unknown>) => ({
        ...session,
        resource: 'https://t3.example.com/mcp',
      }),
    ],
  ])(
    'asks for a new sign-in and keeps the token home when the session %s',
    async (_case, change) => {
      await harness.signIn();
      await harness.rewriteSession(change);
      harness.restart();
      const callsBefore = t3.state.calls.length;
      const draft = await harness.open();

      expect(await harness.call('local.launcher.connection')).toEqual({
        serverUrl: t3.mcpUrl,
        state: 'missing',
        expiresAt: null,
        allowsEdits: false,
      });
      expect(
        await harness.call('local.launcher.options', { draftId: draft.draftId }),
      ).toMatchObject({ status: 'failed', reason: 'sign-in-required' });
      expect((await harness.launch(draft)).outcome).toMatchObject({ reason: 'sign-in-required' });
      await harness.call('local.launcher.signOut');
      expect(t3.state.calls).toHaveLength(callsBefore);
      expect(t3.state.sessions.size).toBe(1);
    },
  );

  it('never sends the token of one server to another', async () => {
    const other = await FakeT3Server.start({ environmentId: 'env-other' });
    await harness.signIn();
    const oldTokens = [...t3.state.sessions.keys()];
    other.addPairingCode(PAIRING_CODE);
    await harness.call('local.launcher.signIn', {
      serverUrl: other.mcpUrl,
      pairingCode: PAIRING_CODE,
      allowEdits: false,
    });
    const callsToOld = t3.state.calls.length;
    const draft = await harness.open();
    const options = await harness.call('local.launcher.options', { draftId: draft.draftId });

    expect(options).toMatchObject({ machines: [{ environmentId: 'env-other' }] });
    expect(t3.state.calls).toHaveLength(callsToOld);
    expect(oldTokens.some((token) => other.state.sessions.has(token))).toBe(false);
    await other.stop();
  });
});
