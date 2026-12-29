import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BridgeHarness, deferred } from './support/bridge-harness';
import { checkCommand, click, discordMessage, selectCommand } from './support/interactions';
import type { ResponseView } from './support/response-view';

const CANCEL = 'Zrušiť';
const CANCELLED = 'Zrušené. Nič sa nespustilo.';
const COUNT = 'Počet vybraných správ';

describe('cancelling', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.usedBefore();
    await harness.start();
  });

  afterEach(() => harness.stop());

  const open = (id = '71'): Promise<ResponseView> =>
    harness.send(checkCommand(discordMessage(id, 'prosím pozri')));

  const select = (id: string): Promise<ResponseView> =>
    harness.send(selectCommand(discordMessage(id, 'a')));

  it('replaces the picker in one answer and forgets the messages collected for it', async () => {
    await select('70');
    const picker = await open();

    const cancelled = await harness.press(picker, CANCEL);

    expect(cancelled.body.type).toBe(7);
    expect(cancelled.text).toBe(CANCELLED);
    expect(cancelled.components).toHaveLength(1);
    expect((await select('72')).text).toBe(`${COUNT}: 1`);
    expect(harness.launcher.requests).toEqual([]);
  });

  it('keeps a message collected after the picker was opened', async () => {
    await select('70');
    const picker = await open();
    await select('72');

    await harness.press(picker, CANCEL);

    expect((await select('73')).text).toBe(`${COUNT}: 2`);
  });

  it('is not undone by an older button', async () => {
    const picker = await open();
    const changed = await harness.choose(picker, 'action', 'Navrhnúť opravu');
    await harness.press(changed, CANCEL);

    for (const button of ['Spustiť', CANCEL]) {
      expect((await harness.press(picker, button)).text).toBe(CANCELLED);
      expect((await harness.press(changed, button)).text).toBe(CANCELLED);
    }
    expect((await harness.choose(changed, 'action', 'Iba skontrolovať')).text).toBe(CANCELLED);
    expect(harness.launcher.requests).toEqual([]);
  });

  it('is not undone by a machine that loads late', async () => {
    const picker = await open();
    const gate = deferred();
    harness.directory.gate = gate.promise;
    const mac = picker.value('machine', 'Mac (offline)');
    const change = click(picker.customId('machine'), [mac]);
    await harness.send(change);
    const loading = await harness.send(click(picker.customId('start')));

    expect((await harness.press(loading, CANCEL)).text).toBe(CANCELLED);
    gate.resolve();

    expect((await harness.edited(change)).text).toBe(CANCELLED);
  });

  it('works after a refused launch and when T3 Code does not answer', async () => {
    harness.launcher.outage = { reason: 'machine-offline', detail: '' };
    const failed = await harness.launch(await open(), 'Spustiť');
    expect((await harness.press(failed, CANCEL)).text).toBe(CANCELLED);

    harness.directory.failure = new Error('down');
    expect((await harness.press(await open(), CANCEL)).text).toBe(CANCELLED);
  });

  it('is too late once the launch was sent', async () => {
    const gate = deferred();
    harness.launcher.gate = gate.promise;
    const picker = await open();
    const start = click(picker.customId('start'));
    const progress = await harness.send(start);
    expect(progress.has('cancel')).toBe(false);

    const late = await harness.send(click(picker.button(CANCEL).custom_id ?? ''));

    expect(late.body).toEqual({ type: 6 });
    gate.resolve();
    expect((await harness.edited(start)).text).toContain('Vlákno beží');
  });

  it('does not claim that nothing started when a thread may exist', async () => {
    harness.launcher.isThreadListed = false;
    harness.launcher.loseReply = new Error('lost');
    const unsure = await harness.launch(await open(), 'Spustiť');

    const cancelled = await harness.press(unsure, CANCEL);

    expect(cancelled.text).toContain('Skorší pokus však mohol vytvoriť vlákno');
    expect(cancelled.text).not.toContain('Nič sa nespustilo');
  });

  it('says that only another thread was not started when one exists', async () => {
    await harness.launch(await open(), 'Spustiť');

    const cancelled = await harness.press(await open(), CANCEL);

    expect(cancelled.text).toBe('Zrušené. Ďalšie vlákno sa nespustilo.');
  });

  it('keeps the picker and the messages when Discord refuses the answer', async () => {
    await select('70');
    const picker = await open();
    harness.discord.override = () => ({ status: 404, body: { code: 10062, message: 'Unknown' } });
    await harness.press(picker, CANCEL);
    await expect.poll(() => harness.log.map(({ event }) => event)).toContain('interaction-failed');
    harness.discord.override = () => null;

    expect((await select('72')).text).toBe(`${COUNT}: 2`);
    const started = await harness.launch(picker, 'Spustiť');
    expect(started.text).toContain('Vlákno beží');
    expect(harness.launcher.requests[0]?.messages).toHaveLength(2);
  });
});
