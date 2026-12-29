import { chmod } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applicationResponse } from './support/application-fixture';
import { Prompt, SKIP_STEPS } from './support/prompts';
import { OTHER_TOKEN, SetupHarness, TOKEN } from './support/setup-harness';

const UNCHANGED = 'nastavenie ostalo bez zmeny';
const refused = { status: 401, body: { message: '401: Unauthorized', code: 0 } };

describe('agent-bridge setup with a refused token', () => {
  it('asks again and stops after the third one', async () => {
    const harness = await SetupHarness.start();
    harness.discord.override = () => refused;
    const { terminal, finish } = harness.open();
    await terminal.answer([Prompt.token, TOKEN], [Prompt.token, TOKEN], [Prompt.token, TOKEN]);
    const { exitCode, text } = await finish();

    expect(exitCode).toBe(1);
    expect(text).toContain('Discord token odmietol');
    expect(text).toContain(UNCHANGED);
    expect(await harness.configuration()).toEqual({});
  });

  it('goes on with the next one that works', async () => {
    const harness = await SetupHarness.start();
    harness.discord.override = ({ authorization }) =>
      authorization === `Bot ${TOKEN}` ? { status: 200, body: applicationResponse() } : refused;
    const { terminal, finish } = harness.open();
    await terminal.answer(
      [Prompt.token, 'with space'],
      [Prompt.token, OTHER_TOKEN],
      [Prompt.token, TOKEN],
      [Prompt.isOwner, ''],
      ...SKIP_STEPS,
    );
    const { exitCode, text } = await finish();

    expect(exitCode).toBe(0);
    expect(text).toContain('obsahuje medzery');
    expect((await harness.configuration())['discord-token']).toBe(`${TOKEN}\n`);
  });
});

describe('agent-bridge setup without a usable answer of Discord', () => {
  it('stops when Discord is unreachable', async () => {
    const harness = await SetupHarness.start();
    const { terminal, finish } = harness.open();
    await terminal.waitFor(Prompt.token);
    await harness.discord.close();
    terminal.input.write(`${TOKEN}\r`);
    const { exitCode, text } = await finish();

    expect(exitCode).toBe(1);
    expect(text).toContain('Discord neodpovedá');
    expect(text).toContain(UNCHANGED);
    expect(await harness.configuration()).toEqual({});
  });

  it.each([{ id: 'x' }, { id: undefined }, { name: 1 }, { flags: 'x' }])(
    'stops when the answer holds %j',
    async (fields) => {
      const harness = await SetupHarness.start();
      harness.application = applicationResponse(fields);
      const path = await harness.privateFile('token', TOKEN);
      const { exitCode, text } = await harness.pipe(['--token-file', path, '--yes']);

      expect(exitCode).toBe(1);
      expect(text).toContain('Discord odpovedal nečakane');
      expect(await harness.configuration()).toEqual({});
    },
  );
});

describe('the token file of agent-bridge setup', () => {
  it.each([
    [0o644, TOKEN, 'chmod 600'],
    [0o600, ' \n', 'prázdny'],
  ])('is refused with mode %o and content %j', async (mode, content, reason) => {
    const harness = await SetupHarness.start();
    const path = await harness.privateFile('token', content, mode);
    const { exitCode, text } = await harness.pipe(['--token-file', path, '--yes']);

    expect(exitCode).toBe(78);
    expect(text).toContain(reason);
    expect(harness.discord.requests).toEqual([]);
  });

  it('must exist and never appears in the message when the token itself is given', async () => {
    const harness = await SetupHarness.start();
    const missing = await harness.pipe(['--token-file', join(harness.home, 'missing'), '--yes']);
    expect(missing.exitCode).toBe(78);
    expect(missing.text).toContain('neexistuje');

    const swapped = await harness.pipe(['--token-file', TOKEN, '--yes']);
    expect(swapped.exitCode).toBe(78);
    expect(swapped.text).toContain('celú cestu');

    const positional = await harness.pipe([TOKEN]);
    expect(positional.exitCode).toBe(1);
    expect(positional.text).toContain('Použitie: agent-bridge');
  });
});

describe('the settings folder of agent-bridge setup', () => {
  it('is refused before any question when others can open it', async () => {
    const harness = await SetupHarness.start();
    await harness.configure(['DISCORD_OWNER_ID=']);
    await chmod(harness.configDir, 0o755);
    const { exitCode, text } = await harness.pipe(['--yes']);

    expect(exitCode).toBe(78);
    expect(text).toContain(`chmod 700 "${harness.configDir}"`);
    expect(harness.discord.requests).toEqual([]);
  });
});
