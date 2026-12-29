import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { APPLICATION_ID, OWNER_ID, STRANGER_ID } from '../discord/support/interactions';
import { Prompt, SKIP_STEPS } from './support/prompts';
import { OTHER_TOKEN, SetupHarness, TOKEN } from './support/setup-harness';

const OLD_APPLICATION_ID = '100000000000000009';

const existing = (harness: SetupHarness, ownerId = OWNER_ID): string[] => [
  '# moje poznámky',
  `DISCORD_APPLICATION_ID=${APPLICATION_ID}`,
  `DISCORD_OWNER_ID=${ownerId}`,
  `DISCORD_BOT_TOKEN_FILE=${harness.tokenFile}`,
  `AGENT_BRIDGE_DATA_DIR=${join(harness.home, 'moje dáta')}`,
  'T3_MCP_URL=http://127.0.0.1:4999/mcp',
];

const quotingData = (lines: readonly string[]): string[] =>
  lines.map((line) => line.replace(/^(AGENT_BRIDGE_DATA_DIR=)(.+)$/, "$1'$2'"));

describe('agent-bridge setup over an existing configuration', () => {
  it('writes nothing when nothing changes', async () => {
    const harness = await SetupHarness.start();
    await harness.configure(quotingData(existing(harness)), TOKEN);
    const before = await harness.configuration();
    const { terminal, finish } = harness.open();
    await terminal.answer([Prompt.storedToken, ''], [Prompt.isOwner, ''], ...SKIP_STEPS);
    const { exitCode, text } = await finish();

    expect(exitCode).toBe(0);
    expect(text).toContain('nič sa nezmenilo');
    expect(text).not.toContain(Prompt.replace);
    expect(await harness.configuration()).toEqual(before);
  });

  it.each(['', 'n'])('stays as it was when the change is answered with "%s"', async (reply) => {
    const harness = await SetupHarness.start();
    await harness.configure(quotingData(existing(harness)), TOKEN);
    const before = await harness.configuration();
    const { terminal, finish } = harness.open();
    await terminal.answer(
      [Prompt.storedToken, 'n'],
      [Prompt.token, OTHER_TOKEN],
      [Prompt.isOwner, ''],
      [Prompt.replace, reply],
    );
    const { exitCode, text } = await finish();

    expect(exitCode).toBe(130);
    expect(text).toContain('token bota: nový');
    expect(text).toContain('nastavenie ostalo bez zmeny');
    expect(await harness.configuration()).toEqual(before);
  });

  it('changes only what is new and keeps comments and other values', async () => {
    const harness = await SetupHarness.start();
    const lines = quotingData(existing(harness)).map((line) =>
      line.replace(APPLICATION_ID, OLD_APPLICATION_ID),
    );
    await harness.configure(lines, OTHER_TOKEN);
    const { terminal, finish } = harness.open();
    await terminal.answer(
      [Prompt.storedToken, 'n'],
      [Prompt.token, TOKEN],
      [Prompt.isOwner, ''],
      [Prompt.replace, 'a'],
      ...SKIP_STEPS,
    );
    const { exitCode, text } = await finish();

    expect(exitCode).toBe(0);
    expect(text).toContain('Ak služba beží, reštartuj ju.');
    expect(text).toContain(`DISCORD_APPLICATION_ID: ${OLD_APPLICATION_ID} -> ${APPLICATION_ID}`);
    expect(await harness.configuration()).toEqual({
      env: `${quotingData(existing(harness)).join('\n')}\n`,
      'discord-token': `${TOKEN}\n`,
    });
  });

  it('asks for a new token when the stored one is refused', async () => {
    const harness = await SetupHarness.start();
    await harness.configure(quotingData(existing(harness)), OTHER_TOKEN);
    const answer = harness.discord.override;
    harness.discord.override = (request) =>
      request.authorization === `Bot ${OTHER_TOKEN}` ? { status: 401, body: {} } : answer(request);
    const { terminal, finish } = harness.open();
    await terminal.answer(
      [Prompt.storedToken, 'a'],
      [Prompt.token, TOKEN],
      [Prompt.isOwner, ''],
      [Prompt.replace, 'a'],
      ...SKIP_STEPS,
    );
    expect((await finish()).exitCode).toBe(0);
    expect((await harness.configuration())['discord-token']).toBe(`${TOKEN}\n`);
  });

  it('keeps another configured user, also with --yes', async () => {
    const harness = await SetupHarness.start();
    await harness.configure(quotingData(existing(harness, STRANGER_ID)), TOKEN);
    const before = await harness.configuration();
    const { exitCode, text } = await harness.pipe(['--yes']);

    expect(exitCode).toBe(0);
    expect(text).toContain(`${Prompt.keepOwner}, ID ${STRANGER_ID}?`);
    expect(await harness.configuration()).toEqual(before);
  });

  it('keeps an unchanged token in the settings and moves a new one to its file', async () => {
    const harness = await SetupHarness.start();
    const inline = [`DISCORD_OWNER_ID=${OWNER_ID}`, `DISCORD_BOT_TOKEN=${OTHER_TOKEN}`];
    await harness.configure(inline);
    expect((await harness.pipe(['--yes'])).exitCode).toBe(0);
    const kept = await harness.configuration();
    expect(Object.keys(kept)).toEqual(['env']);
    expect(kept['env']).toContain(`DISCORD_BOT_TOKEN=${OTHER_TOKEN}\n`);

    const path = await harness.privateFile('token', TOKEN);
    expect((await harness.pipe(['--token-file', path, '--yes'])).exitCode).toBe(0);
    const moved = await harness.configuration();
    expect(moved['discord-token']).toBe(`${TOKEN}\n`);
    expect(moved['env']).toContain(`DISCORD_BOT_TOKEN_FILE=${harness.tokenFile}`);
    expect(moved['env']).not.toContain('DISCORD_BOT_TOKEN=');
  });

  it('does not take over a token file without a settings file unasked', async () => {
    const harness = await SetupHarness.start();
    await harness.configure([], OTHER_TOKEN);
    await rm(harness.envFile);
    const { terminal, finish } = harness.open();
    await terminal.answer(
      [Prompt.storedToken, 'n'],
      [Prompt.token, TOKEN],
      [Prompt.isOwner, ''],
      [Prompt.replace, 'n'],
    );
    expect((await finish()).exitCode).toBe(130);
    expect(await harness.configuration()).toEqual({ 'discord-token': `${OTHER_TOKEN}\n` });
  });

  it('warns about values of the process that win over the file', async () => {
    const harness = await SetupHarness.start();
    const path = await harness.privateFile('token', TOKEN);
    const { text } = await harness.pipe(['--token-file', path, '--yes'], '', {
      DISCORD_OWNER_ID: STRANGER_ID,
    });
    expect(text).toContain('majú prednosť pred súborom: DISCORD_OWNER_ID');
  });
});

describe('a failed save of agent-bridge setup', () => {
  it('leaves everything when another stored value is invalid', async () => {
    const harness = await SetupHarness.start();
    await harness.configure(['T3_MCP_URL=http://example.com/mcp']);
    const before = await harness.configuration();
    const path = await harness.privateFile('token', TOKEN);
    const { exitCode, text } = await harness.pipe(['--token-file', path, '--yes']);

    expect(exitCode).toBe(78);
    expect(text).toContain('- T3_MCP_URL: musí používať https');
    expect(text).toContain('nastavenie ostalo bez zmeny');
    expect(await harness.configuration()).toEqual(before);
  });

  it.skipIf(process.getuid?.() === 0)('leaves everything when a file is not writable', async () => {
    const harness = await SetupHarness.start();
    const locked = join(harness.home, 'locked');
    const lockedToken = join(locked, 'token');
    await mkdir(locked, { mode: 0o700 });
    await writeFile(lockedToken, OTHER_TOKEN, { mode: 0o600 });
    await harness.configure([
      `DISCORD_APPLICATION_ID=${OLD_APPLICATION_ID}`,
      `DISCORD_BOT_TOKEN_FILE=${lockedToken}`,
    ]);
    const before = await harness.configuration();
    await chmod(locked, 0o500);
    const path = await harness.privateFile('token', TOKEN);
    const { exitCode, text } = await harness.pipe(['--token-file', path, '--yes']);
    await chmod(locked, 0o700);

    expect(exitCode).toBe(1);
    expect(text).toContain('EACCES');
    expect(await harness.configuration()).toEqual(before);
    expect(await readFile(lockedToken, 'utf8')).toBe(OTHER_TOKEN);
  });
});
