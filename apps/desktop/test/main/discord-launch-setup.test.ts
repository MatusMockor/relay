import { mkdir, readFile, rm } from 'node:fs/promises';
import { FakeT3Server } from '@relay/agent-launch/testing';
import {
  APPLICATION_ID,
  applicationResponse,
  type FakeDiscord,
  OWNER_ID,
  STRANGER_ID,
  TEAM,
} from '@relay/discord-bridge/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiscordLaunchHarness, PAIRING_CODE } from './support/discord-launch-harness';
import { DISCORD_TOKEN, startFakeDiscord } from './support/discord-service';
import { createTempDir, type TempDir } from './support/temp-dir';

let dir: TempDir;
let discord: FakeDiscord;
let t3: FakeT3Server;
let harness: DiscordLaunchHarness;

beforeEach(async () => {
  dir = await createTempDir();
  discord = await startFakeDiscord();
  t3 = await FakeT3Server.start();
  harness = new DiscordLaunchHarness(dir, discord, t3);
});

afterEach(async () => {
  await harness.close();
  await discord.close();
  await t3.stop();
  await dir.remove();
});

describe('the setup of the Discord service in Relay', () => {
  it('is refused while T3 Code is hidden and contacts nobody', async () => {
    await harness.allow(false);
    const refused = await Promise.all([
      harness.request('local.discordLaunch.state'),
      harness.request('local.discordLaunch.verify', { source: 'token', token: DISCORD_TOKEN }),
      harness.request('local.discordLaunch.registerCommands'),
      harness.request('local.discordLaunch.setEnabled', { enabled: true }),
      harness.request('local.discordLaunch.doctor'),
    ]);

    expect(refused.map((result) => (result.ok ? 'ok' : result.error.code))).toEqual(
      refused.map(() => 'forbidden'),
    );
    expect(discord.requests).toEqual([]);
  });

  it('reports changes only while T3 Code is visible', async () => {
    await harness.allow(false);
    const events: unknown[] = [];
    const codes: string[] = [];
    const follow = () =>
      harness.rendererBridge.subscribe('local.discordLaunch.changes', {
        onEvent: (event) => events.push(event),
        onError: ({ code }) => codes.push(code),
      });
    follow();
    await vi.waitFor(() => {
      expect(codes).toEqual(['forbidden']);
    });
    expect(events).toEqual([]);

    await harness.allow();
    const stop = follow();
    await vi.waitFor(() => {
      expect(events).toContainEqual({ type: 'changed' });
    });
    stop();
  });

  it('starts empty, off and without a sign-in', async () => {
    expect(await harness.call('local.discordLaunch.state')).toEqual({
      application: null,
      connection: { serverUrl: null, state: 'missing', expiresAt: null, allowsEdits: false },
      defaultServerUrl: 'http://127.0.0.1:3773/mcp',
      enabled: false,
      service: {
        state: 'off',
        waitsUntil: null,
        retryAt: null,
        connectingSince: null,
        lastProblem: null,
      },
      canTakeOver: false,
    });
    expect(
      await harness.request('local.discordLaunch.setEnabled', { enabled: true }),
    ).toMatchObject({ ok: false, error: { code: 'conflict' } });
  });

  it('finds the application and its problems and saves it after the confirmation', async () => {
    await harness.allow();
    harness.application = applicationResponse({ bot_public: true });
    const found = await harness.call('local.discordLaunch.verify', {
      source: 'token',
      token: ` ${DISCORD_TOKEN}\n`,
    });

    expect(found).toMatchObject({
      status: 'found',
      application: { id: APPLICATION_ID, name: 'Môj most' },
      owner: { kind: 'user', id: OWNER_ID, name: 'Jana (jana)' },
      concerns: [{ setting: 'public-bot', state: 'wrong' }],
    });
    expect((await harness.call('local.discordLaunch.state')).application).toBeNull();
    const saved = await harness.call('local.discordLaunch.save', {
      verificationId: found.status === 'found' ? found.verificationId : '',
      ownerId: STRANGER_ID,
      confirmed: false,
    });

    expect(saved).toMatchObject({
      status: 'saved',
      state: { application: { id: APPLICATION_ID, ownerId: OWNER_ID, commandsRegistered: false } },
    });
  });

  it('keeps the token away from the renderer, logs and plain files', async () => {
    await harness.setUp();
    const answers = await Promise.all([
      harness.call('local.discordLaunch.state'),
      harness.call('local.discordLaunch.verify', { source: 'saved' }),
      harness.call('local.discordLaunch.registerCommands'),
      harness.call('local.discordLaunch.doctor'),
      harness.request('secure.get', { key: 'discord-launch/settings' }),
      harness.request('secure.get', { key: 'settings' }),
    ]);

    expect(JSON.stringify(answers)).not.toContain(DISCORD_TOKEN);
    expect(JSON.stringify(harness.logs.records)).not.toContain(DISCORD_TOKEN);
    expect(await readFile(dir.file('secrets.bin'), 'latin1')).not.toContain(DISCORD_TOKEN);
  });

  it('asks for the user ID only when a team owns the application', async () => {
    await harness.allow();
    harness.application = applicationResponse({ team: TEAM });
    const verificationId = await harness.verify();
    const save = (ownerId: string | null) =>
      harness.request('local.discordLaunch.save', { verificationId, ownerId, confirmed: false });

    expect(await save(null)).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
    expect(await save('123')).toMatchObject({ ok: false });
    expect(await save(STRANGER_ID)).toMatchObject({
      ok: true,
      data: { state: { application: { ownerId: STRANGER_ID } } },
    });
  });

  it('replaces a saved token only after another confirmation', async () => {
    await harness.setUp();
    const verificationId = await harness.verify('fake.other-token_value');
    const save = (confirmed: boolean) =>
      harness.call('local.discordLaunch.save', { verificationId, ownerId: null, confirmed });

    expect(await save(false)).toEqual({
      status: 'confirmation-required',
      changes: [{ kind: 'token' }],
    });
    expect((await save(true)).status).toBe('saved');
    expect(
      await harness.request('local.discordLaunch.save', {
        verificationId,
        ownerId: null,
        confirmed: true,
      }),
    ).toMatchObject({ ok: false, error: { code: 'conflict' } });
  });

  it('takes the new name of an application with the same token', async () => {
    await harness.setUp();
    harness.application = applicationResponse({ name: 'Premenovaný most' });
    const verificationId = await harness.verify();

    expect(
      await harness.call('local.discordLaunch.save', {
        verificationId,
        ownerId: null,
        confirmed: false,
      }),
    ).toMatchObject({
      status: 'saved',
      state: { application: { id: APPLICATION_ID, name: 'Premenovaný most' } },
    });
  });

  it('says that the commands are registered even when it cannot remember it', async () => {
    await harness.setUp();
    await mkdir(dir.file('discord-launch.json'));

    expect(await harness.call('local.discordLaunch.registerCommands')).toMatchObject({
      status: 'registered',
    });
    await rm(dir.file('discord-launch.json'), { recursive: true });
  });

  it('explains a refused token and an unreachable Discord', async () => {
    await harness.allow();
    const verify = () =>
      harness.call('local.discordLaunch.verify', { source: 'token', token: DISCORD_TOKEN });
    discord.override = () => ({ status: 401, body: { message: '401', code: 0 } });
    expect(await verify()).toEqual({ status: 'failed', reason: 'invalid-token' });
    discord.override = () => ({ status: 200, body: { id: 'x' } });
    expect(await verify()).toEqual({ status: 'failed', reason: 'unexpected-response' });
    await discord.close();
    expect(await verify()).toEqual({ status: 'failed', reason: 'unreachable' });
    await discord.listen();
  });

  it('registers the commands and remembers it for that application', async () => {
    await harness.setUp();
    expect(await harness.call('local.discordLaunch.registerCommands')).toEqual({
      status: 'registered',
      commands: ['Skontrolovať v kóde', 'Pridať do výberu'],
    });
    await harness.reopen();
    expect((await harness.call('local.discordLaunch.state')).application).toMatchObject({
      commandsRegistered: true,
    });

    discord.override = () => ({ status: 401, body: { message: '401', code: 0 } });
    expect(await harness.call('local.discordLaunch.registerCommands')).toEqual({
      status: 'failed',
      reason: 'invalid-token',
    });
  });

  it('signs in to T3 Code only for checks and proposals', async () => {
    await harness.setUp();
    expect(await harness.signIn()).toMatchObject({
      status: 'signed-in',
      connection: { serverUrl: t3.mcpUrl, state: 'active', allowsEdits: false },
    });
    expect([...t3.state.sessions.values()].map(({ access }) => access)).toEqual([
      'approval-required',
    ]);
    const { connection } = await harness.call('local.discordLaunch.signOut');
    expect(connection.state).toBe('missing');
    expect(JSON.stringify(harness.logs.records)).not.toContain(PAIRING_CODE);
  });

  it('offers the live models and keeps the chosen default in the data of the service', async () => {
    await harness.setUp();
    expect(await harness.call('local.discordLaunch.models')).toMatchObject({
      agents: null,
      failure: { reason: 'sign-in-required' },
    });
    await harness.signIn();
    const { agents } = await harness.call('local.discordLaunch.models');
    const [agent] = agents ?? [];
    expect(agent).toBeDefined();
    expect(await harness.call('local.discordLaunch.defaultModel')).toBeNull();
    const model = {
      instanceId: agent?.instanceId ?? '',
      driverKind: agent?.driverKind ?? null,
      model: agent?.model ?? '',
    };
    await harness.call('local.discordLaunch.setDefaultModel', model);
    await harness.reopen();

    expect(await harness.call('local.discordLaunch.defaultModel')).toEqual(model);
  });

  it('checks everything and says what to do in Relay', async () => {
    await harness.allow();
    expect(await harness.call('local.discordLaunch.doctor')).toMatchObject([
      { name: 'Nastavenie', status: 'failed' },
    ]);
    await harness.setUp();
    const checks = await harness.call('local.discordLaunch.doctor');
    expect(checks.map(({ name, status }) => [name, status])).toEqual([
      ['Databáza', 'ok'],
      ['Discord', 'ok'],
      ['Prihlásenie do T3 Code', 'failed'],
      ['Stroje', 'failed'],
    ]);
    expect(JSON.stringify(checks)).toContain('Prihlás sa v tejto časti znova.');
    expect(JSON.stringify(checks)).not.toMatch(/agent-bridge|T3_MCP_URL/);

    await harness.signIn();
    const signedIn = await harness.call('local.discordLaunch.doctor');
    expect(signedIn.every(({ status }) => status === 'ok')).toBe(true);
  });
});
