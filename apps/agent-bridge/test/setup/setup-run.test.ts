import { readdir } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { describe, expect, it } from 'vitest';
import { APPLICATION_ID, OWNER_ID } from '../discord/support/interactions';
import { Prompt, SKIP_STEPS } from './support/prompts';
import { PAIRING_CODE, SetupHarness, TOKEN } from './support/setup-harness';

const savedValues = (harness: SetupHarness, tokenFile: string): Record<string, string> => ({
  DISCORD_APPLICATION_ID: APPLICATION_ID,
  DISCORD_OWNER_ID: OWNER_ID,
  DISCORD_BOT_TOKEN_FILE: tokenFile,
  AGENT_BRIDGE_DATA_DIR: harness.dataDir,
});

const expectSaved = async (harness: SetupHarness): Promise<void> => {
  const { env, ...others } = await harness.configuration();
  const { name, path } = await harness.savedToken();
  expect({ ...parseEnv(env ?? '') }).toEqual(savedValues(harness, path));
  expect(others).toEqual({ [name]: `${TOKEN}\n` });
  expect(await harness.modes(harness.configDir, harness.envFile, path, harness.dataDir)).toEqual([
    0o700, 0o600, 0o600, 0o700,
  ]);
};

describe('agent-bridge setup in a terminal', () => {
  it('asks only for the token and confirmations and finishes every step', async () => {
    const harness = await SetupHarness.start();
    harness.t3.addPairingCode(PAIRING_CODE);
    const { terminal, finish } = harness.open([], { T3_MCP_URL: harness.t3.mcpUrl });
    await terminal.answer(
      [Prompt.token, TOKEN],
      [Prompt.isOwner, ''],
      [Prompt.register, 'a'],
      [Prompt.installed, 'áno'],
      [Prompt.signIn, ''],
      [Prompt.allowEdits, ''],
      [Prompt.pairing, PAIRING_CODE],
      [Prompt.doctor, ''],
    );
    const { exitCode, text } = await finish();

    expect(exitCode, text).toBe(0);
    await expectSaved(harness);
    expect(text).toContain(`Aplikácia: Môj most, ID ${APPLICATION_ID}`);
    expect(text).toContain(`Vlastník aplikácie: Jana (jana), ID ${OWNER_ID}`);
    expect(text).toContain('[OK] Nastavenie aplikácie v Developer Portáli je správne.');
    expect(text).toContain('Registrácia nahradí VŠETKY príkazy aplikácie Môj most');
    expect(text).toContain(
      `https://discord.com/oauth2/authorize?client_id=${APPLICATION_ID}&integration_type=1&scope=applications.commands`,
    );
    expect(text).toContain('[OK] Stroje');
    expect(text).toContain('  [OK] Prihlásenie do T3 Code\n');
    expect(text).toContain('Službu spustíš cez: bin/agent-bridge start');
    expect(harness.discord.requests.map(({ method, path }) => `${method} ${path}`)).toEqual([
      'GET /applications/@me',
      `PUT /applications/${APPLICATION_ID}/commands`,
      'GET /gateway/bot',
    ]);
    expect(await readdir(harness.dataDir)).toContain('t3-session.json');
  });

  it('lets every following step be skipped and says how to do it later', async () => {
    const harness = await SetupHarness.start();
    const { terminal, finish } = harness.open();
    await terminal.answer([Prompt.token, TOKEN], [Prompt.isOwner, 'a'], ...SKIP_STEPS);
    const { exitCode, text } = await finish();

    expect(exitCode).toBe(0);
    await expectSaved(harness);
    expect(text).toContain('[PRESKOČENÉ] Registrácia príkazov, dokončíš cez: bin/agent-bridge reg');
    expect(text).toContain('[PRESKOČENÉ] Prihlásenie do T3 Code');
    expect(text).toContain('[PRESKOČENÉ] Kontrola');
    expect(harness.discord.requests).toHaveLength(1);
  });

  it('goes on after a failed step and reports it in the summary', async () => {
    const harness = await SetupHarness.start();
    const { terminal, finish } = harness.open([], { T3_MCP_URL: harness.t3.mcpUrl });
    await terminal.answer([Prompt.token, TOKEN], [Prompt.isOwner, '']);
    await terminal.waitFor(Prompt.register);
    harness.discord.override = () => ({ status: 403, body: { message: 'no', code: 50001 } });
    terminal.input.write('a\r');
    await terminal.answer(
      [Prompt.installed, 'n'],
      [Prompt.signIn, 'a'],
      [Prompt.allowEdits, 'n'],
      [Prompt.pairing, PAIRING_CODE],
      [Prompt.pairing, ''],
      [Prompt.doctor, 'n'],
    );
    const { exitCode, text } = await finish();

    expect(exitCode).toBe(0);
    expect(text).toContain('Príkaz zlyhal (DiscordAPIError, 50001, 403).');
    expect(text).toContain('T3 Code kód odmietol');
    expect(text).toContain('[CHYBA] Registrácia príkazov');
    expect(text).toContain('[PRESKOČENÉ] Prihlásenie do T3 Code');
  });

  it('puts the data under XDG_DATA_HOME and names another settings file in commands', async () => {
    const harness = await SetupHarness.start();
    const envFile = `${harness.home}/iné nastavenie/env`;
    const { terminal, finish } = harness.open([], {
      XDG_DATA_HOME: `${harness.home}/xdg`,
      AGENT_BRIDGE_ENV_FILE: envFile,
    });
    await terminal.answer([Prompt.token, TOKEN], [Prompt.isOwner, ''], ...SKIP_STEPS);
    const { text } = await finish();

    expect(await harness.modes(`${harness.home}/xdg/agent-bridge`, envFile)).toEqual([
      0o700, 0o600,
    ]);
    expect(text).toContain(`AGENT_BRIDGE_ENV_FILE='${envFile}' bin/agent-bridge start`);
  });
});

describe('agent-bridge setup without a terminal', () => {
  it('takes the token from a private file and needs no answers with --yes', async () => {
    const harness = await SetupHarness.start();
    const path = await harness.privateFile('token', `${TOKEN}\n`);
    const { exitCode, text } = await harness.pipe(['--token-file', path, '--yes']);

    expect(exitCode, text).toBe(0);
    await expectSaved(harness);
    expect(text).toContain(`súbor ${path} môžeš zmazať`);
    expect(text).toContain('[PRESKOČENÉ] Registrácia príkazov');
    expect(harness.discord.requests.map(({ method }) => method)).toEqual(['GET']);
  });

  it('reads the token and the answers line by line from a pipe', async () => {
    const harness = await SetupHarness.start();
    const { exitCode, text } = await harness.pipe([], `${TOKEN}\na\nn\nn\nn\nn\n`);
    expect(exitCode, text).toBe(0);
    await expectSaved(harness);
  });

  it('changes nothing when the answers are missing', async () => {
    const harness = await SetupHarness.start();
    const path = await harness.privateFile('token', TOKEN);
    const { exitCode, text } = await harness.pipe(['--token-file', path]);
    expect(exitCode).toBe(130);
    expect(text).toContain('--yes');
    expect(await harness.configuration()).toEqual({});
  });
});
