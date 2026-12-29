import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BridgeHarness, deferred } from './support/bridge-harness';
import { CHANNEL_ID, checkCommand, click, discordMessage } from './support/interactions';
import { LOCAL } from './support/memory-agent-directory';
import { threadUrl } from './support/memory-agent-launcher';
import type { ResponseView } from './support/response-view';

const NOTICE = 'Z tejto správy už vzniklo vlákno';
const AGAIN = 'Spustiť ďalšie';
const AGAIN_AND_REMEMBER = 'Spustiť ďalšie a zapamätať pre tento kanál';

describe('a source that already has a thread', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.usedBefore();
    await harness.start();
  });

  afterEach(() => harness.stop());

  const open = (): Promise<ResponseView> =>
    harness.send(checkCommand(discordMessage('71', 'prosím pozri')));

  it('shows the link the owner never received above the picker', async () => {
    harness.discord.override = ({ method }) =>
      method === 'PATCH' ? { status: 404, body: { code: 10008, message: 'Unknown' } } : null;
    await harness.launch(await open(), 'Spustiť');
    await vi.waitFor(() => {
      expect(harness.log.map(({ event }) => event)).toContain('launch-result-undelivered');
    });
    harness.discord.override = () => null;

    const reopened = await open();

    expect(reopened.text.startsWith(NOTICE)).toBe(true);
    expect(reopened.button('Otvoriť vlákno').url).toBe(threadUrl(LOCAL, 'thread-1'));
    expect(reopened.selected('project')).toBe('Projekt beta');
    expect(reopened.has('start')).toBe(false);
    expect(reopened.has('start-remember')).toBe(false);
    expect(reopened.components.length).toBeLessThanOrEqual(40);
  });

  it('shows the link also when T3 Code cannot load the picker', async () => {
    await harness.launch(await open(), 'Spustiť');
    harness.directory.failure = new Error('down');

    const reopened = await open();

    expect(reopened.text.startsWith(NOTICE)).toBe(true);
    expect(reopened.button('Otvoriť vlákno').url).toBe(threadUrl(LOCAL, 'thread-1'));
    expect(reopened.button('Skúsiť znova').disabled).toBe(false);
  });

  it('starts another thread with one deliberate click and links the newest one', async () => {
    await harness.launch(await open(), 'Spustiť');

    const started = await harness.launch(await open(), AGAIN);

    expect(started.button('Otvoriť vlákno').url).toBe(threadUrl(LOCAL, 'thread-2'));
    expect(harness.launcher.requests.map(({ repeat }) => repeat === true)).toEqual([false, true]);
    expect((await open()).button('Otvoriť vlákno').url).toBe(threadUrl(LOCAL, 'thread-2'));
  });

  it('can remember the choice of another thread', async () => {
    await harness.launch(await open(), 'Spustiť');

    await harness.launch(await open(), AGAIN_AND_REMEMBER);

    await expect(harness.preferences.forContainer('discord', CHANNEL_ID)).resolves.toMatchObject({
      projectId: 'beta',
    });
  });

  it('starts one thread from two pickers opened before the first start', async () => {
    const [first, second] = [await open(), await open()];
    const gate = deferred();
    harness.launcher.gate = gate.promise;
    const starts = [first, second].map((view) => click(view.customId('start')));
    for (const start of starts) {
      await harness.send(start);
    }
    gate.resolve();

    const [started, refused] = await Promise.all(starts.map((start) => harness.edited(start)));

    expect(harness.launcher.threads.size).toBe(1);
    expect(started?.text).toContain('Vlákno beží');
    expect(refused?.text.startsWith(NOTICE)).toBe(true);
    expect(refused?.button(AGAIN).disabled).toBe(false);
  });
});
