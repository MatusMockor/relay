import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BridgeHarness, deferred } from './support/bridge-harness';
import { checkCommand, click, discordMessage, selectCommand } from './support/interactions';
import { LOCAL } from './support/memory-agent-directory';
import { threadUrl } from './support/memory-agent-launcher';
import type { ResponseView } from './support/response-view';

const WARNING = 'Toto zadanie možno už beží';

describe('a source with an unsettled launch', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.start();
  });

  afterEach(() => harness.stop());

  const open = (): Promise<ResponseView> =>
    harness.send(checkCommand(discordMessage('71', 'prosím pozri')));

  const launch = async (customId: string): Promise<ResponseView> => {
    const pressed = click(customId);
    await harness.send(pressed);
    return harness.edited(pressed);
  };

  const press = (view: ResponseView, label: string): Promise<ResponseView> =>
    harness.send(click(view.button(label).custom_id ?? ''));

  const loseFirstLaunch = async (): Promise<ResponseView> => {
    harness.launcher.loseReply = new Error('reply lost');
    const unsure = await launch((await open()).customId('start'));
    harness.launcher.loseReply = null;
    return unsure;
  };

  it('shows the existing thread when T3 Code knows it', async () => {
    await loseFirstLaunch();

    const reopened = await open();

    expect(reopened.text).toContain('Toto zadanie už beží');
    expect(reopened.button('Otvoriť vlákno').url).toBe(threadUrl(LOCAL, 'thread-1'));
    expect(reopened.has('start')).toBe(false);
    expect(harness.launcher.requests).toHaveLength(1);
  });

  it('offers a new check and a separate explicit start when it is not found', async () => {
    harness.launcher.isThreadListed = false;
    await loseFirstLaunch();

    const warned = await open();
    expect(warned.text).toContain(WARNING);
    expect(warned.has('start')).toBe(false);
    expect(warned.has('start-remember')).toBe(false);
    const checked = await press(warned, 'Overiť znova');
    expect(checked.text).toContain(WARNING);
    expect(harness.launcher.requests).toHaveLength(1);

    const started = await launch(checked.button('Spustiť aj tak').custom_id ?? '');

    expect(started.text).toContain('Vlákno beží v projekte Projekt beta.');
    const [first, second] = harness.launcher.requests;
    expect(second?.repeat).toBe(true);
    expect(second?.requestKey).not.toBe(first?.requestKey);
  });

  it('starts the choice shown next to the warning', async () => {
    harness.launcher.isThreadListed = false;
    const unsure = await loseFirstLaunch();
    expect(unsure.text).toContain(WARNING);

    const changed = await harness.send(click(unsure.customId('action'), ['fix']));
    expect(changed.text).toContain(WARNING);
    await launch(changed.button('Spustiť aj tak').custom_id ?? '');

    expect(harness.launcher.requests[1]?.choice.action).toBe('fix');
  });

  it('finds the thread with a later check', async () => {
    harness.launcher.isThreadListed = false;
    const unsure = await loseFirstLaunch();
    harness.launcher.isThreadListed = true;

    const found = await press(unsure, 'Overiť znova');

    expect(found.button('Otvoriť vlákno').url).toBe(threadUrl(LOCAL, 'thread-1'));
  });

  it('does not let a second open picker start the same source by accident', async () => {
    const second = await open();
    harness.launcher.isThreadListed = false;
    await loseFirstLaunch();

    const refused = await launch(second.customId('start'));

    expect(refused.text).toContain(WARNING);
    expect(harness.launcher.threads.size).toBe(1);
  });

  it('does not replace a running launch with the result of an older check', async () => {
    harness.launcher.isThreadListed = false;
    const unsure = await loseFirstLaunch();
    const check = deferred();
    harness.launcher.reconcileGate = check.promise;
    const verify = click(unsure.button('Overiť znova').custom_id ?? '');
    expect((await harness.send(verify)).body).toEqual({ type: 6 });

    const started = await launch(unsure.button('Spustiť aj tak').custom_id ?? '');
    harness.launcher.isThreadListed = true;
    check.resolve();

    expect(started.button('Otvoriť vlákno').url).toBe(threadUrl(LOCAL, 'thread-2'));
    const late = await harness.edited(verify);
    expect(late.button('Otvoriť vlákno').url).toBe(threadUrl(LOCAL, 'thread-2'));
  });

  it('does not let a check cancel the loading of another machine', async () => {
    harness.launcher.isThreadListed = false;
    const unsure = await loseFirstLaunch();
    const lists = deferred();
    harness.directory.gate = lists.promise;
    const mac = unsure.value('machine', 'Mac (offline)');
    const change = click(unsure.customId('machine'), [mac]);
    await harness.send(change);
    const loading = await harness.send(click(unsure.customId('action'), ['fix']));
    expect(loading.button('Overiť znova').disabled).toBe(true);

    await press(loading, 'Overiť znova');
    lists.resolve();

    const loaded = await harness.edited(change);
    expect(loaded.selected('project')).toBe('Projekt mac-gamma');
    expect(loaded.button('Spustiť aj tak').disabled).toBe(false);
  });

  it('drops the messages of a found launch from the selection', async () => {
    await harness.send(selectCommand(discordMessage('70', 'a')));
    await loseFirstLaunch();
    await open();

    const added = await harness.send(selectCommand(discordMessage('72', 'b')));

    expect(added.text).toContain('Počet vybraných správ: 1');
  });
});
