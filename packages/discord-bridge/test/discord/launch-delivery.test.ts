import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BridgeHarness } from './support/bridge-harness';
import {
  checkCommand,
  click,
  discordMessage,
  selectCommand,
  type SentInteraction,
} from './support/interactions';
import type { ResponseView } from './support/response-view';

const SECRET_TEXT = 'dôverný obsah správy';

describe('starting a thread when Discord misbehaves', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.usedBefore();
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

  it('never launches a choice that Discord did not show', async () => {
    const picker = await open();
    const failure = { status: 404, body: { code: 10062, message: 'Unknown interaction' } };
    harness.discord.override = ({ path }) => (path.endsWith('/callback') ? failure : null);
    const change = click(picker.customId('action'), ['fix']);
    harness.discord.sendInteraction(change.payload);
    await vi.waitFor(() => {
      expect(harness.log.map(({ event }) => event)).toContain('interaction-failed');
    });
    harness.discord.override = () => null;

    const refused = await harness.send(click(picker.customId('start')));

    expect(refused.text).toContain('Výber sa medzitým zmenil.');
    expect(refused.selected('action')).toBe('Opraviť vo vlastnej vetve');
    expect(harness.launcher.requests).toEqual([]);
    await harness.edited(await press(refused.customId('start')));
    expect(harness.launcher.requests[0]?.choice.action).toBe('fix');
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
    harness.launcher.outage = { reason: 'unavailable', detail: SECRET_TEXT };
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
