import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BridgeHarness, deferred } from './support/bridge-harness';
import {
  CHANNEL_ID,
  checkCommand,
  click,
  discordMessage,
  selectCommand,
} from './support/interactions';
import { LOCAL } from './support/memory-agent-directory';
import { threadUrl } from './support/memory-agent-launcher';
import type { ResponseView } from './support/response-view';

const WARNING = 'Toto zadanie možno už beží';
const NOTICE = 'Z tejto správy už vzniklo vlákno';

describe('a source with an unsettled launch', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.usedBefore();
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

  const loseFirstLaunch = async (control = 'start'): Promise<ResponseView> => {
    harness.launcher.loseReply = new Error('reply lost');
    const changed = await harness.choose(await open(), 'action', 'Opraviť vo vlastnej vetve');
    const unsure = await launch(changed.customId(control));
    harness.launcher.loseReply = null;
    return unsure;
  };

  it('shows the existing thread when T3 Code knows it', async () => {
    await loseFirstLaunch();

    const reopened = await open();

    expect(reopened.text.startsWith(NOTICE)).toBe(true);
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
    const checked = await harness.press(warned, 'Overiť znova');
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

    const changed = await harness.send(click(unsure.customId('action'), ['propose']));
    expect(changed.text).toContain(WARNING);
    await launch(changed.button('Spustiť aj tak').custom_id ?? '');

    expect(harness.launcher.requests[1]?.choice.action).toBe('propose');
  });

  it('finds the thread with a later check and finishes what the owner asked for', async () => {
    harness.launcher.isThreadListed = false;
    const unsure = await loseFirstLaunch('start-remember');
    await expect(harness.preferences.lastUsed()).resolves.toMatchObject({ action: 'check' });
    harness.launcher.isThreadListed = true;
    const changed = await harness.choose(unsure, 'action', 'Navrhnúť opravu');

    const found = await harness.press(changed, 'Overiť znova');

    expect(found.button('Otvoriť vlákno').url).toBe(threadUrl(LOCAL, 'thread-1'));
    expect(found.text).not.toContain(WARNING);
    const first = harness.launcher.requests[0]?.choice;
    await expect(harness.preferences.lastUsed()).resolves.toEqual(first);
    await expect(harness.preferences.forContainer('discord', CHANNEL_ID)).resolves.toEqual(first);
    await expect(harness.archive.search('prosím', 5)).resolves.toHaveLength(1);
  });

  it('finishes the same writes after the message is opened again', async () => {
    await loseFirstLaunch();

    await open();

    await expect(harness.preferences.lastUsed()).resolves.toMatchObject({ action: 'fix' });
    await expect(harness.preferences.forContainer('discord', CHANNEL_ID)).resolves.toBeNull();
    await expect(harness.archive.search('prosím', 5)).resolves.toHaveLength(1);
  });

  it('finishes the writes when another picker finds the thread by its start', async () => {
    const second = await open();
    harness.launcher.isThreadListed = false;
    await loseFirstLaunch('start-remember');
    harness.launcher.isThreadListed = true;

    const found = await launch(second.customId('start'));

    expect(found.text.startsWith(NOTICE)).toBe(true);
    expect(harness.launcher.threads.size).toBe(1);
    await expect(harness.preferences.forContainer('discord', CHANNEL_ID)).resolves.toMatchObject({
      projectId: 'beta',
    });
    await expect(harness.archive.search('prosím', 5)).resolves.toHaveLength(1);
  });

  it('says when the choice of a found thread could not be remembered', async () => {
    await loseFirstLaunch('start-remember');
    harness.preferences.refusal = new Error('disk full');
    expect((await open()).text).toContain('Voľbu sa nepodarilo zapamätať.');

    harness.preferences.refusal = null;

    expect((await open()).text).not.toContain('Voľbu sa nepodarilo zapamätať.');
    await expect(harness.preferences.forContainer('discord', CHANNEL_ID)).resolves.toMatchObject({
      projectId: 'beta',
    });
  });

  it('does not replace a newer choice with the one of a launch found late', async () => {
    harness.launcher.isThreadListed = false;
    await loseFirstLaunch('start-remember');
    harness.clock.advance(60_000);
    const other = await harness.send(checkCommand(discordMessage('72', 'iné')));
    const changed = await harness.choose(other, 'action', 'Navrhnúť opravu');
    await launch(changed.customId('start-remember'));
    harness.launcher.isThreadListed = true;

    expect((await open()).text.startsWith(NOTICE)).toBe(true);

    const newer = { action: 'propose' };
    await expect(harness.preferences.lastUsed()).resolves.toMatchObject(newer);
    await expect(harness.preferences.forContainer('discord', CHANNEL_ID)).resolves.toMatchObject(
      newer,
    );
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
    const loading = await harness.send(click(unsure.customId('action'), ['propose']));
    expect(loading.button('Overiť znova').disabled).toBe(true);

    await harness.press(loading, 'Overiť znova');
    lists.resolve();

    const loaded = await harness.edited(change);
    expect(loaded.selected('machine')).toBe('Mac (offline)');
    const chosen = await harness.choose(loaded, 'project', 'Projekt mac-gamma');
    expect(chosen.button('Spustiť aj tak').disabled).toBe(false);
  });

  it('drops the messages of a found launch from the selection', async () => {
    await harness.send(selectCommand(discordMessage('70', 'a')));
    await loseFirstLaunch();
    await open();

    const added = await harness.send(selectCommand(discordMessage('72', 'b')));

    expect(added.text).toContain('Počet vybraných správ: 1');
  });
});
