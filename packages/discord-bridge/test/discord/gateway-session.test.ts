import { setTimeout as sleep } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkDiscordLogin } from '../../src/discord';
import { BOT_TOKEN, BridgeHarness, deferred } from './support/bridge-harness';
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
    await sleep(700);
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

  it('does not connect when it is stopped during discovery', async () => {
    const gate = deferred();
    await harness.discord.listen();
    harness.discord.override = async () => {
      await gate.promise;
      return null;
    };
    const bridge = harness.bridge();
    const starting = bridge.start();
    await vi.waitFor(() => {
      expect(harness.discord.requests).toHaveLength(1);
    });

    await bridge.stop();
    gate.resolve();
    await starting;

    await sleep(200);
    expect(harness.discord.upgradeAttempts).toBe(0);
  });

  it('closes a socket that opens while it is being stopped', async () => {
    const gate = deferred();
    await harness.discord.listen();
    harness.discord.upgradeGate = gate.promise;
    const bridge = harness.bridge();
    const starting = bridge.start();
    await vi.waitFor(() => {
      expect(harness.discord.upgradeAttempts).toBe(1);
    });

    const stopping = bridge.stop();
    gate.resolve();
    await Promise.all([starting, stopping]);

    await vi.waitFor(() => {
      expect(harness.discord.openSockets).toBe(0);
    });
    expect(harness.log).not.toContainEqual({ event: 'gateway-ready' });
  });

  it('does not wait for a socket that never answers the close', async () => {
    await harness.discord.listen();
    const bridge = harness.bridge({ closeGraceMs: 100 });
    await bridge.start();
    harness.discord.stopReading();
    const startedAt = performance.now();

    await bridge.stop();

    expect(performance.now() - startedAt).toBeLessThan(2_000);
    expect(harness.discord.openSockets).toBe(1);
  });

  it('does not reconnect when it is stopped between connections', async () => {
    await harness.discord.listen();
    const bridge = harness.bridge();
    await bridge.start();
    harness.discord.dropConnection(1011);
    await vi.waitFor(() => {
      expect(harness.log).toContainEqual({ event: 'gateway-closed', code: 1011 });
    });

    await bridge.stop();

    await sleep(800);
    expect(harness.discord.connections).toBe(1);
  });

  it('slows down when the socket itself is refused', async () => {
    harness.discord.refuseUpgrades = true;
    await harness.discord.listen();
    const bridge = harness.bridge({ backoff: { initialMs: 60_000, maximumMs: 60_000 } });
    const starting = bridge.start();
    await vi.waitFor(() => {
      expect(harness.log).toContainEqual({
        event: 'gateway-retry',
        delayMs: 60_000,
        failure: null,
      });
    }, 5_000);

    await sleep(700);
    expect(harness.discord.upgradeAttempts).toBe(2);
    await bridge.stop();
    await starting;
  });

  it.each([{}, { url: 'nonsense' }, { url: 'ws://example.test' }])(
    'does not connect to a malformed discovery answer %j',
    async (change) => {
      let answers = 0;
      harness.discord.override = () => {
        answers += 1;
        return answers === 1
          ? {
              status: 200,
              body: {
                shards: 1,
                session_start_limit: {
                  total: 1,
                  remaining: 1,
                  reset_after: 0,
                  max_concurrency: 1,
                },
                ...change,
              },
            }
          : null;
      };

      await harness.start();

      expect(answers).toBeGreaterThan(1);
      expect(harness.discord.connections).toBe(1);
      expect(harness.log.map(({ event }) => event)).toContain('gateway-retry');
    },
  );

  it('checks the login without opening a gateway connection', async () => {
    await harness.discord.listen();
    const { apiUrl } = harness.discord;

    await expect(checkDiscordLogin(BOT_TOKEN, apiUrl)).resolves.toMatchObject({
      status: 'ok',
      information: { session_start_limit: { remaining: 999 } },
    });
    harness.discord.override = () => ({ status: 401, body: { code: 0, message: 'Unauthorized' } });
    await expect(checkDiscordLogin(BOT_TOKEN, apiUrl)).resolves.toEqual({
      status: 'invalid-token',
    });
    harness.discord.override = () => ({ status: 200, body: {} });
    await expect(checkDiscordLogin(BOT_TOKEN, apiUrl)).resolves.toEqual({
      status: 'unreachable',
    });
    harness.discord.override = () => ({ status: 500, body: {} });
    await expect(checkDiscordLogin(BOT_TOKEN, apiUrl)).resolves.toEqual({
      status: 'unreachable',
    });
    expect(harness.discord.connections).toBe(0);
  });
});
