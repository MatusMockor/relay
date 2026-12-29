import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkDiscordLogin } from '../../src/discord';
import { BOT_TOKEN, BridgeHarness } from './support/bridge-harness';
import { discordMessage, selectCommand } from './support/interactions';

describe('gateway session', () => {
  let harness: BridgeHarness;

  beforeEach(() => {
    harness = new BridgeHarness();
  });

  afterEach(() => harness.stop());

  it('identifies with no intents and receives interactions', async () => {
    await harness.start();

    const identify = harness.discord.frames.find(({ op }) => op === 2);
    expect(identify?.d).toMatchObject({ intents: 0, token: BOT_TOKEN });
    const view = await harness.send(selectCommand(discordMessage('11', 'ahoj')));
    expect(view.text).toContain('Počet vybraných správ: 1');
  });

  it.each([null, 1011, 4000])(
    'resumes after close code %s and handles what it missed',
    async (code) => {
      await harness.start();
      const missed = selectCommand(discordMessage('12', 'počas výpadku'));

      harness.discord.dropConnection(code);
      harness.discord.sendInteraction(missed.payload);

      expect((await harness.response(missed)).text).toContain('Počet vybraných správ: 1');
      expect(harness.discord.connections).toBe(2);
      expect(harness.discord.frames.map(({ op }) => op)).toContain(6);
      expect(harness.fatal).toEqual([]);
    },
  );

  it('keeps trying with growing delays while Discord is unavailable', async () => {
    let failures = 0;
    harness.discord.override = ({ path }) => {
      failures += path === '/gateway/bot' ? 1 : 0;
      return failures <= 8 ? { status: 503, body: {} } : null;
    };

    await harness.start();

    const delays = harness.log.flatMap((entry) =>
      entry.event === 'gateway-retry' ? [entry.delayMs] : [],
    );
    expect(delays).toEqual([5, 10]);
    expect(harness.log).toContainEqual({ event: 'gateway-ready' });
  });

  it.each([
    [4004, 'invalid-token'],
    [4013, 'invalid-intents'],
    [4014, 'invalid-intents'],
  ])('gives up when the first connection closes with %i', async (code, reason) => {
    harness.discord.closeOnIdentify = code;

    await expect(harness.start()).rejects.toMatchObject({ name: 'GatewayFatalError', reason });

    expect(harness.discord.connections).toBe(1);
    expect(harness.log).toContainEqual({ event: 'gateway-fatal', reason });
  });

  it('gives up when the REST API refuses the token', async () => {
    harness.discord.override = () => ({ status: 401, body: { code: 0, message: 'Unauthorized' } });

    await expect(harness.start()).rejects.toMatchObject({ reason: 'invalid-token' });
  });

  it('reports a permanent close of a running session once and does not reconnect', async () => {
    await harness.start();

    harness.discord.dropConnection(4004);

    await vi.waitFor(() => {
      expect(harness.fatal).toEqual(['invalid-token']);
    });
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(harness.discord.connections).toBe(1);
  });

  it('can be stopped while it is still waiting for Discord', async () => {
    await harness.discord.listen();
    harness.discord.override = () => ({ status: 503, body: {} });
    const bridge = harness.bridge({ backoff: { initialMs: 60_000, maximumMs: 60_000 } });
    const starting = bridge.start();
    await vi.waitFor(() => {
      expect(harness.log.map(({ event }) => event)).toContain('gateway-retry');
    });

    await bridge.stop();

    await expect(starting).resolves.toBeUndefined();
  });

  it('checks the login without opening a gateway connection', async () => {
    await harness.discord.listen();
    const { apiUrl } = harness.discord;

    await expect(checkDiscordLogin(BOT_TOKEN, apiUrl)).resolves.toBe('ok');
    harness.discord.override = () => ({ status: 401, body: { code: 0, message: 'Unauthorized' } });
    await expect(checkDiscordLogin(BOT_TOKEN, apiUrl)).resolves.toBe('invalid-token');
    harness.discord.override = () => ({ status: 500, body: {} });
    await expect(checkDiscordLogin(BOT_TOKEN, apiUrl)).resolves.toBe('unreachable');
    expect(harness.discord.connections).toBe(0);
  });
});
