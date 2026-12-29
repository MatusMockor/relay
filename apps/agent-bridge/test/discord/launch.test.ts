import type { LaunchFailureReason } from '@relay/agent-launch';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DRAFT_TTL_MS } from '../../src/discord/draft/draft-store';
import { BridgeHarness, deferred } from './support/bridge-harness';
import {
  CHANNEL_ID,
  GUILD_ID,
  checkCommand,
  click,
  discordMessage,
  selectCommand,
  type SentInteraction,
} from './support/interactions';
import { LOCAL } from './support/memory-agent-directory';
import { THREAD_URL } from './support/recording-launcher';
import type { ResponseView } from './support/response-view';

const SECRET_TEXT = 'dôverný obsah správy';

describe('starting a thread', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.start();
  });

  afterEach(() => harness.stop());

  const open = (): Promise<ResponseView> =>
    harness.send(checkCommand(discordMessage('71', SECRET_TEXT)));

  const press = async (customId: string): Promise<SentInteraction> => {
    const pressed = click(customId);
    await harness.send(pressed);
    return pressed;
  };

  it('shows progress at once and then the link in the same message', async () => {
    const gate = deferred();
    harness.launcher.gate = gate.promise;
    const picker = await open();

    const start = click(picker.customId('start'));
    const progress = await harness.send(start);

    expect(progress.body.type).toBe(7);
    expect(progress.text).toBe('Spúšťam...');
    expect(progress.components).toHaveLength(1);
    expect(harness.discord.edits(start.token)).toHaveLength(0);

    gate.resolve();
    const result = await harness.edited(start);
    expect(result.text).toBe('Vlákno beží v projekte Projekt beta.');
    expect(result.button('Otvoriť vlákno').url).toBe(THREAD_URL);
  });

  it('hands over the complete request', async () => {
    const picker = await open();

    await harness.edited(await press(picker.customId('start')));

    expect(harness.launcher.requests).toEqual([
      {
        requestKey: expect.stringMatching(/^[0-9a-f]{64}$/) as string,
        container: {
          kind: 'discord',
          workspaceId: GUILD_ID,
          containerId: CHANNEL_ID,
          name: 'general',
          url: `https://discord.com/channels/${GUILD_ID}/${CHANNEL_ID}`,
        },
        messages: [
          expect.objectContaining({
            id: '71',
            text: SECRET_TEXT,
            url: `https://discord.com/channels/${GUILD_ID}/${CHANNEL_ID}/71`,
          }),
        ],
        choice: {
          environmentId: LOCAL,
          projectId: 'beta',
          instanceId: 'claude',
          model: 'opus',
          action: 'check',
        },
        note: null,
      },
    ]);
  });

  it('saves the last choice and the archive, and the channel only on request', async () => {
    await harness.edited(await press((await open()).customId('start')));
    await expect(harness.preferences.lastUsed()).resolves.toMatchObject({ projectId: 'beta' });
    await expect(harness.preferences.forContainer('discord', CHANNEL_ID)).resolves.toBeNull();
    await expect(harness.archive.search('dôverný', 5)).resolves.toHaveLength(1);

    await harness.edited(await press((await open()).customId('start-remember')));
    await expect(harness.preferences.forContainer('discord', CHANNEL_ID)).resolves.toMatchObject({
      projectId: 'beta',
    });
  });

  it('starts one thread for a double click', async () => {
    const gate = deferred();
    harness.launcher.gate = gate.promise;
    const picker = await open();
    const first = click(picker.customId('start'));
    const second = click(picker.customId('start-remember'));

    harness.discord.sendInteraction(first.payload);
    harness.discord.sendInteraction(second.payload);

    expect((await harness.response(second)).body).toEqual({ type: 6 });
    gate.resolve();
    await harness.edited(first);
    const late = await harness.send(click(picker.customId('start')));
    expect(late.text).toBe('Vlákno beží v projekte Projekt beta.');
    expect(harness.launcher.requests).toHaveLength(1);
    expect(harness.discord.edits(second.token)).toHaveLength(0);
  });

  it.each<[LaunchFailureReason, string]>([
    ['sign-in-required', 'Prihlásenie do T3 Code vypršalo.'],
    ['machine-offline', 'Vybraný stroj je offline'],
    ['machine-expired', 'Prepojenie s vybraným strojom vypršalo'],
    ['project-missing', 'Projekt sa na vybranom stroji nenašiel'],
    ['agent-unavailable', 'Vybraný agent alebo model nie je dostupný'],
    ['access-denied', 'nemá oprávnenie na túto akciu'],
    ['uncertain', 'Nepodarilo sa potvrdiť, či vlákno vzniklo.'],
  ])('explains the failure %s and offers a retry', async (reason, text) => {
    harness.launcher.outcome = { status: 'failed', reason, detail: 'internal english detail' };

    const result = await harness.edited(await press((await open()).customId('start')));

    expect(result.text).toContain(text);
    expect(result.text).not.toContain('english');
    expect(result.button('Skúsiť znova').custom_id).toMatch(/:retry$/);
    await expect(harness.preferences.lastUsed()).resolves.toBeNull();
  });

  it('adds the reason T3 Code gave when it did not start the thread', async () => {
    harness.launcher.outcome = {
      status: 'failed',
      reason: 'unavailable',
      detail: 'T3 Code to odmietol: **chyba**',
    };

    const result = await harness.edited(await press((await open()).customId('start')));

    expect(result.text).toBe(
      'Vlákno sa nepodarilo spustiť. Skús to znova o chvíľu.\nT3 Code to odmietol\\: \\*\\*chyba\\*\\*',
    );
    expect(result.button('Skúsiť znova').custom_id).toMatch(/:retry$/);
  });

  it('retries with the same request key and still remembers the channel', async () => {
    harness.launcher.outcome = { status: 'failed', reason: 'unavailable', detail: '' };
    const started = harness.launcher;
    const failed = await harness.edited(await press((await open()).customId('start-remember')));
    started.outcome = {
      status: 'started',
      environmentId: LOCAL,
      threadId: 'thread-2',
      url: THREAD_URL,
    };

    const result = await harness.edited(await press(failed.button('Skúsiť znova').custom_id ?? ''));

    expect(result.text).toContain('Vlákno beží');
    const keys = started.requests.map(({ requestKey }) => requestKey);
    expect(keys).toHaveLength(2);
    expect(new Set(keys).size).toBe(1);
    await expect(harness.preferences.forContainer('discord', CHANNEL_ID)).resolves.toMatchObject({
      projectId: 'beta',
    });
  });

  it('uses a new request key for a new picker on the same message', async () => {
    await harness.edited(await press((await open()).customId('start')));
    await harness.edited(await press((await open()).customId('start')));

    const keys = harness.launcher.requests.map(({ requestKey }) => requestKey);
    expect(new Set(keys).size).toBe(2);
  });

  it('treats a crash of the launcher as uncertain', async () => {
    harness.launcher.crash = new Error(SECRET_TEXT);

    const result = await harness.edited(await press((await open()).customId('start')));

    expect(result.text).toContain('Nepodarilo sa potvrdiť');
    expect(JSON.stringify(harness.log)).not.toContain(SECRET_TEXT);
  });

  it('delivers the result of a launch that outlives the draft', async () => {
    const gate = deferred();
    harness.launcher.gate = gate.promise;
    const start = await press((await open()).customId('start'));

    harness.clock.advance(DRAFT_TTL_MS);
    await open();
    gate.resolve();

    expect((await harness.edited(start)).text).toContain('Vlákno beží');
  });

  it('keeps the selection when the launch fails', async () => {
    await harness.send(selectCommand(discordMessage('70', 'a')));
    harness.launcher.outcome = { status: 'failed', reason: 'machine-offline', detail: '' };

    await harness.edited(await press((await open()).customId('start')));

    const added = await harness.send(selectCommand(discordMessage('72', 'b')));
    expect(added.text).toContain('Počet vybraných správ: 2');
  });

  it('does not launch when Discord did not accept the click', async () => {
    const picker = await open();
    harness.discord.override = ({ path }) =>
      path.endsWith('/callback')
        ? { status: 404, body: { code: 10062, message: 'Unknown interaction' } }
        : null;

    const start = click(picker.customId('start'));
    harness.discord.sendInteraction(start.payload);
    const restored = await harness.edited(start);

    expect(restored.has('start')).toBe(true);
    expect(harness.launcher.requests).toEqual([]);
    harness.discord.override = () => null;
    await harness.edited(await press(picker.customId('start')));
    expect(harness.launcher.requests).toHaveLength(1);
  });

  it('launches when Discord says the click is already acknowledged', async () => {
    const picker = await open();
    harness.discord.override = ({ path }) =>
      path.endsWith('/callback')
        ? { status: 400, body: { code: 40060, message: 'Already acknowledged' } }
        : null;

    const start = await press(picker.customId('start'));

    expect((await harness.edited(start)).text).toContain('Vlákno beží');
  });

  it('sends only private responses and logs no text, token or secret', async () => {
    await harness.send(selectCommand(discordMessage('70', SECRET_TEXT)));
    const picker = await open();
    harness.launcher.outcome = { status: 'failed', reason: 'unavailable', detail: SECRET_TEXT };
    const start = await press(picker.customId('start'));
    const failed = await harness.edited(start);
    harness.discord.override = ({ method }) =>
      method === 'PATCH' ? { status: 404, body: { code: 10008, message: SECRET_TEXT } } : null;
    const retry = await press(failed.button('Skúsiť znova').custom_id ?? '');
    await vi.waitFor(() => {
      expect(harness.log.map(({ event }) => event)).toContain('launch-result-undelivered');
    });

    const outgoing = harness.discord.requests.filter(({ path }) => path !== '/gateway/bot');
    expect(outgoing.length).toBeGreaterThan(5);
    for (const { path, authorization, body } of outgoing) {
      expect(path).toMatch(
        /^\/(interactions\/\d+\/[^/]+\/callback|webhooks\/\d+\/[^/]+\/messages\/@original)$/,
      );
      expect(authorization).toBeNull();
      const { type, data } = body as { type?: number; data?: { flags?: number } };
      expect([undefined, 4, 6, 7]).toContain(type);
      expect(type === 4 ? data?.flags : 32832).toBe(32832);
    }
    const log = JSON.stringify(harness.log);
    expect(log).not.toContain(SECRET_TEXT);
    expect(log).not.toContain(start.token);
    expect(log).not.toContain(retry.token);
    expect(log).not.toContain('fake-bot-token');
  });
});
