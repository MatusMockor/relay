import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FakeT3Server } from '@relay/agent-launch/testing';
import { openBridgeDatabase, SqliteIdentifyWindowRepository } from '@relay/discord-bridge';
import { APPLICATION_ID } from '@relay/discord-bridge/testing';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { BOT_TOKEN, CliHarness, PAIRING_CODE } from './support/cli-harness';

const sessionFile = (harness: CliHarness): string => join(harness.dataDir, 't3-session.json');

describe('agent-bridge usage and configuration', () => {
  it('prints the usage for an unknown command', async () => {
    const harness = await CliHarness.start();
    const { exitCode, stderr } = harness.run(['unknown']);
    expect(await exitCode).toBe(1);
    expect(stderr.text).toContain('Použitie: agent-bridge');
  });

  it.each(['start', 'register-commands', 't3-sign-in', 'doctor'])(
    'stops %s with every configuration problem in Slovak',
    async (command) => {
      const harness = await CliHarness.start();
      const env = { DISCORD_OWNER_ID: 'me', AGENT_BRIDGE_DATA_DIR: '' };
      const { exitCode, stderr } = harness.run([command], { env });
      expect(await exitCode).toBe(78);
      expect(stderr.text).toContain('- DISCORD_OWNER_ID: musí byť ID z Discordu');
      expect(stderr.text).toContain('- AGENT_BRIDGE_DATA_DIR: chýba hodnota');
      expect(harness.discord.requests).toEqual([]);
    },
  );
});

describe('agent-bridge register-commands', () => {
  it('registers both message commands', async () => {
    const harness = await CliHarness.start();
    const { exitCode, stdout } = harness.run(['register-commands']);
    expect(await exitCode).toBe(0);
    expect(stdout.text).toContain('Skontrolovať v kóde, Pridať do výberu');
    expect(harness.discord.requests.map(({ method }) => method)).toEqual(['PUT']);
  });

  it('reports a refused token without printing it', async () => {
    const harness = await CliHarness.start();
    harness.discord.override = () => ({ status: 401, body: { message: '401', code: 0 } });
    const { exitCode, stderr } = harness.run(['register-commands']);
    expect(await exitCode).toBe(1);
    expect(stderr.text).toContain('401');
    expect(stderr.text).not.toContain(BOT_TOKEN);
  });
});

describe('agent-bridge t3-sign-in', () => {
  it.each([
    [[], 'approval-required'],
    [['--allow-edits'], 'auto-accept-edits'],
  ])('saves a session with options %j', async (options, grantedMode) => {
    const harness = await CliHarness.start();
    expect(await harness.signIn(...options)).toBe(0);
    expect(JSON.parse(await readFile(sessionFile(harness), 'utf8'))).toMatchObject({
      grantedMode,
      environmentId: harness.t3.state.local.environmentId,
    });
  });

  it('explains a rejected code without repeating it', async () => {
    const harness = await CliHarness.start();
    const { exitCode, stdout, stderr } = harness.run(['t3-sign-in'], { input: PAIRING_CODE });
    expect(await exitCode).toBe(1);
    expect(stderr.text).toContain('kód odmietol');
    expect(stdout.text + stderr.text).not.toContain(PAIRING_CODE);
  });

  it('refuses an empty code and explains when T3 Code is not running', async () => {
    const harness = await CliHarness.start();
    const empty = harness.run(['t3-sign-in']);
    expect(await empty.exitCode).toBe(1);
    expect(empty.stderr.text).toContain('prázdny');

    await harness.t3.stop();
    const offline = harness.run(['t3-sign-in'], { input: PAIRING_CODE });
    expect(await offline.exitCode).toBe(1);
    expect(offline.stderr.text).toContain('T3 Code neodpovedá');
  });
});

describe('agent-bridge doctor', () => {
  it('passes when everything works and changes nothing outside', async () => {
    const harness = await CliHarness.start();
    await harness.signIn();
    const { exitCode, stdout } = harness.run(['doctor']);

    expect(await exitCode).toBe(0);
    expect(stdout.text).toMatch(/\[OK\] Nastavenie/);
    expect(stdout.text).toMatch(/\[OK\] Databáza/);
    expect(stdout.text).toMatch(/\[OK\] Discord: token platí/);
    expect(stdout.text).toMatch(/\[OK\] Prihlásenie do T3 Code: platí do \d{4}-\d{2}-\d{2}/);
    expect(stdout.text).toMatch(/\[OK\] Stroje: .+ - dostupný/);
    expect(harness.discord.requests.map(({ method }) => method)).toEqual(['GET']);
    expect(harness.t3.threads).toEqual([]);
  });

  it('says until when the service waits for the daily limit of Discord', async () => {
    const harness = await CliHarness.start();
    await harness.signIn();
    harness.discord.startLimit = {
      ...harness.discord.startLimit,
      remaining: 3,
      reset_after: 3_600_000,
    };
    const { exitCode, stdout } = harness.run(['doctor']);
    expect(await exitCode).toBe(0);
    expect(stdout.text).toMatch(
      /\[POZOR\] Discord: token platí, .+čaká do \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC/,
    );
  });

  it('says the same when the service itself counted too many new sessions', async () => {
    const harness = await CliHarness.start();
    await harness.signIn();
    const database = await openBridgeDatabase(harness.dataDir);
    await new SqliteIdentifyWindowRepository(database.db).save(
      APPLICATION_ID,
      { startedAtMs: Date.now(), used: 900 },
      new AbortController().signal,
    );
    database.close();

    const doctor = harness.run(['doctor']);
    expect(await doctor.exitCode).toBe(0);
    expect(doctor.stdout.text).toContain('[POZOR] Discord: token platí');

    const service = harness.run(['start']);
    await vi.waitFor(() => {
      expect(service.stdout.text).toContain('"level":"warn","event":"gateway-identify-wait"');
    });
    service.signals.emit('SIGTERM', 'SIGTERM');
    expect(await service.exitCode).toBe(0);
    expect(harness.discord.upgradeAttempts).toBe(0);
  });

  it('warns about an unreachable machine', async () => {
    const harness = await CliHarness.start();
    await harness.signIn();
    harness.t3.linkMachine({ label: 'Druhý stroj', status: 'unreachable' });
    const { exitCode, stdout } = harness.run(['doctor']);
    expect(await exitCode).toBe(0);
    expect(stdout.text).toMatch(/\[POZOR\] Stroje: .+Druhý stroj - nedostupný/);
  });

  it('does not call machines healthy when their lookup fails', async () => {
    const harness = await CliHarness.start();
    await harness.signIn();
    harness.t3.failNext('t3_environment_links', {
      type: 'tool-error',
      code: 'orchestration_error',
      message: 'x',
    });
    const { exitCode, stdout } = harness.run(['doctor']);
    expect(await exitCode).toBe(1);
    expect(stdout.text).toContain('[CHYBA] Stroje: T3 Code nevrátil zoznam strojov');
    expect(stdout.text).not.toContain('dostupný');
  });

  it('asks for a new sign-in when the address of T3 Code changed', async () => {
    const harness = await CliHarness.start();
    await harness.signIn();
    const other = await FakeT3Server.start();
    onTestFinished(() => other.stop());
    const { exitCode, stdout } = harness.run(['doctor'], { env: { T3_MCP_URL: other.mcpUrl } });
    expect(await exitCode).toBe(1);
    expect(stdout.text).toContain('[CHYBA] Prihlásenie do T3 Code: nie je vydané pre adresu');
    expect(stdout.text).toContain('[CHYBA] Stroje: T3 Code vyžaduje nové prihlásenie');
  });

  it('lists every failure', async () => {
    const harness = await CliHarness.start();
    harness.discord.override = () => ({ status: 401, body: { message: '401', code: 0 } });
    const { exitCode, stdout } = harness.run(['doctor']);
    expect(await exitCode).toBe(1);
    expect(stdout.text).toContain('[CHYBA] Discord: token neplatí');
    expect(stdout.text).toContain('[CHYBA] Prihlásenie do T3 Code: chýba');
    expect(stdout.text).toContain('[CHYBA] Stroje');
  });

  it('goes on when the database cannot be opened', async () => {
    const harness = await CliHarness.start();
    await harness.signIn();
    await mkdir(join(harness.dataDir, 'agent-bridge.sqlite'));
    const { exitCode, stdout } = harness.run(['doctor']);
    expect(await exitCode).toBe(1);
    expect(stdout.text).toContain('[CHYBA] Databáza: Cesta');
    expect(stdout.text).toContain(
      '[POZOR] Discord: token platí, ale počet nových spojení uložený v službe sa nepodarilo overiť.',
    );
    expect(stdout.text).not.toContain('[OK] Discord');
  });

  it('tells how to fix an open or damaged session file', async () => {
    const harness = await CliHarness.start();
    await harness.signIn();
    await chmod(sessionFile(harness), 0o644);
    const open = harness.run(['doctor']);
    expect(await open.exitCode).toBe(1);
    expect(open.stdout.text).toContain('chmod 600');

    await writeFile(sessionFile(harness), '{}');
    await chmod(sessionFile(harness), 0o600);
    const damaged = harness.run(['doctor']);
    expect(await damaged.exitCode).toBe(1);
    expect(damaged.stdout.text).toContain('je poškodený');
  });
});
