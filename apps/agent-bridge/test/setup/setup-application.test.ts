import { parseEnv } from 'node:util';
import { describe, expect, it } from 'vitest';
import { STRANGER_ID } from '../discord/support/interactions';
import { TEAM, applicationResponse } from './support/application-fixture';
import { Prompt, SKIP_STEPS } from './support/prompts';
import { type FinishedSetup, SetupHarness, TOKEN } from './support/setup-harness';

const savedOwner = async (harness: SetupHarness): Promise<string | undefined> =>
  parseEnv((await harness.configuration())['env'] ?? '')['DISCORD_OWNER_ID'];

const inspect = async (fields: Readonly<Record<string, unknown>>): Promise<FinishedSetup> => {
  const harness = await SetupHarness.start();
  harness.application = applicationResponse(fields);
  const path = await harness.privateFile('token', TOKEN);
  return harness.pipe(['--token-file', path, '--yes']);
};

describe('the owner in agent-bridge setup', () => {
  it.each([
    [{ team: TEAM }, 'Aplikáciu vlastní tím Testovací tím'],
    [{ owner: undefined }, 'Discord neuviedol vlastníka'],
  ])('is asked for with %j', async (fields, reason) => {
    const harness = await SetupHarness.start();
    harness.application = applicationResponse(fields);
    const { terminal, finish } = harness.open();
    await terminal.answer(
      [Prompt.token, TOKEN],
      [Prompt.ownerId, 'jana'],
      [Prompt.ownerId, STRANGER_ID],
      ...SKIP_STEPS,
    );
    const { exitCode, text } = await finish();

    expect(exitCode).toBe(0);
    expect(text).toContain(reason);
    expect(text).toContain('Režim vývojára');
    expect(text).toContain('17 až 20 číslic');
    expect(text).not.toContain(Prompt.isOwner);
    expect(await savedOwner(harness)).toBe(STRANGER_ID);
  });

  it('is asked for when the found account is not theirs', async () => {
    const harness = await SetupHarness.start();
    const { terminal, finish } = harness.open();
    await terminal.answer(
      [Prompt.token, TOKEN],
      [Prompt.isOwner, 'n'],
      [Prompt.ownerId, STRANGER_ID],
      ...SKIP_STEPS,
    );
    expect((await finish()).exitCode).toBe(0);
    expect(await savedOwner(harness)).toBe(STRANGER_ID);
  });

  it('cannot be guessed for a team without a terminal', async () => {
    const { exitCode, text } = await inspect({ team: TEAM });
    expect(exitCode).toBe(1);
    expect(text).toContain('nastavenie ostalo bez zmeny');
  });

  it('is shown without control characters', async () => {
    const { text } = await inspect({ name: 'Most\u001b[2J\u202e' });
    expect(text).toContain('Aplikácia: Most[2J, ID');
  });
});

describe('the application settings in agent-bridge setup', () => {
  it.each([
    [{ integration_types_config: {} }, 'zapni User Install'],
    [{ integration_types_config: { '0': {}, '1': {} } }, 'vypni Guild Install'],
    [{ bot_public: true }, 'Bot > Public Bot: vypni ho'],
    [{ flags: 1 << 13 }, 'Privileged Gateway Intents'],
    [{ flags: 1 << 14 }, 'Privileged Gateway Intents'],
    [{ flags: 1 << 19 }, 'Privileged Gateway Intents'],
    [{ interactions_endpoint_url: 'https://example.com/x' }, 'Interactions Endpoint URL'],
  ])('are reported for %j', async (fields, place) => {
    const { exitCode, text } = await inspect(fields);
    expect(exitCode).toBe(0);
    expect(text).toContain('[POZOR] Toto oprav, setup to sám nemení:');
    expect(text.match(/^ {2}- .+$/gm)).toEqual([expect.stringContaining(place)]);
  });

  it('are reported all at once and never changed', async () => {
    const harness = await SetupHarness.start();
    harness.application = applicationResponse({
      integration_types_config: { '0': {} },
      bot_public: true,
      flags: 1 << 18,
      interactions_endpoint_url: 'https://example.com/x',
    });
    const path = await harness.privateFile('token', TOKEN);
    const { text } = await harness.pipe(['--token-file', path, '--yes']);

    expect(text.match(/^ {2}- .+$/gm)).toHaveLength(5);
    expect(harness.discord.requests.map(({ method }) => method)).toEqual(['GET']);
  });

  it('are named as unverified when Discord leaves them out', async () => {
    const { exitCode, text } = await inspect({
      integration_types_config: undefined,
      bot_public: undefined,
      flags: undefined,
      interactions_endpoint_url: undefined,
    });
    expect(exitCode).toBe(0);
    expect(text).toContain('[POZOR] Toto Discord neuviedol, over to:');
    expect(text).not.toContain('Toto oprav');
    expect(text.match(/^ {2}- .+$/gm)).toHaveLength(5);
  });

  it('are fine with flags that are not privileged intents', async () => {
    const { text } = await inspect({ flags: (1 << 23) | (1 << 6) });
    expect(text).toContain('[OK] Nastavenie aplikácie');
  });
});
