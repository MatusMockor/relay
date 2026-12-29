import { setTimeout as delay } from 'node:timers/promises';
import { beforeEach, describe, expect, it } from 'vitest';
import { type BridgeHarness, deferred } from './support/bridge-harness';
import { click, discordMessage, selectCommand } from './support/interactions';
import { LAUNCH, LiveBench } from './support/live-bench';
import type { ResponseView } from './support/response-view';

const CANCEL = 'Zrušiť';
const START = 'Spustiť';
const CANCELLED = 'Výber bol zrušený.';
const MAY_RUN = 'Skorší pokus však mohol vytvoriť vlákno';
const COUNT = 'Počet vybraných správ';

describe('cancelling', () => {
  let bench: LiveBench;
  let harness: BridgeHarness;

  beforeEach(async () => {
    bench = await LiveBench.start({ bridge: { deferAfterMs: 300 } });
    harness = bench.harness;
    await harness.usedBefore();
  });

  const open = (id = '71'): Promise<ResponseView> => bench.open(id);

  const select = (id: string): Promise<ResponseView> =>
    harness.send(selectCommand(discordMessage(id, 'a')));

  const refuseCancel = async (view: ResponseView): Promise<void> => {
    harness.discord.override = () => ({ status: 404, body: { code: 10062, message: 'Unknown' } });
    await harness.press(view, CANCEL);
    await expect.poll(() => harness.log.map(({ event }) => event)).toContain('interaction-failed');
    harness.discord.override = () => null;
  };

  it('replaces the picker in one answer and forgets the messages collected for it', async () => {
    await select('70');
    const picker = await open();

    const cancelled = await harness.press(picker, CANCEL);

    expect(cancelled.body.type).toBe(7);
    expect(cancelled.text).toBe(CANCELLED);
    expect(cancelled.components).toHaveLength(1);
    expect((await select('72')).text).toBe(`${COUNT}: 1`);
    expect(bench.launches).toEqual([]);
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

    for (const button of [START, CANCEL]) {
      expect((await harness.press(picker, button)).text).toBe(CANCELLED);
      expect((await harness.press(changed, button)).text).toBe(CANCELLED);
    }
    expect((await harness.choose(changed, 'action', 'Iba skontrolovať')).text).toBe(CANCELLED);
    expect(bench.launches).toEqual([]);
  });

  const startLoadingMac = async (picker: ResponseView) => {
    const gate = deferred();
    bench.mac.gate = gate.promise;
    const change = click(picker.customId('machine'), [picker.value('machine', 'Mac')]);
    await harness.send(change);
    const loading = await harness.send(click(picker.customId('start')));
    return { change, gate, loading };
  };

  it('is not undone by a machine that loads late', async () => {
    const { change, gate, loading } = await startLoadingMac(await open());

    expect((await harness.press(loading, CANCEL)).text).toBe(CANCELLED);
    gate.resolve();

    expect((await harness.edited(change)).text).toBe(CANCELLED);
  });

  it('works after a refused launch and when T3 Code does not answer', async () => {
    const picker = await open();
    bench.t3.state.local.projects = [];
    const failed = await harness.launch(picker, START);
    expect(failed.text).toContain('Projekt sa na vybranom stroji nenašiel');
    expect((await harness.press(failed, CANCEL)).text).toBe(CANCELLED);

    await bench.signIn();
    await bench.t3.stop();
    expect((await harness.press(await open(), CANCEL)).text).toBe(CANCELLED);
  });

  it('is too late once the launch was sent', async () => {
    const picker = await open();
    const gate = deferred();
    bench.t3.state.local.gate = gate.promise;
    const start = click(picker.customId('start'));
    const progress = await harness.send(start);
    expect(progress.has('cancel')).toBe(false);

    const late = await harness.send(click(picker.button(CANCEL).custom_id ?? ''));

    expect(late.body).toEqual({ type: 6 });
    gate.resolve();
    expect((await harness.edited(start)).text).toContain('Vlákno beží');
  });

  it('claims nothing about a launch from another picker of the same message', async () => {
    const [first, second] = [await open(), await open()];
    const gate = deferred();
    bench.t3.state.local.gate = gate.promise;
    const start = click(first.customId('start'));
    await harness.send(start);

    const cancelled = await harness.press(second, CANCEL);

    expect(cancelled.text).toBe(CANCELLED);
    gate.resolve();
    expect((await harness.edited(start)).text).toContain('Vlákno beží');
    expect(bench.t3.threads).toHaveLength(1);
  });

  it('warns that a thread may exist after a lost answer', async () => {
    const picker = await open();
    bench.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 100 });
    const unsure = await harness.launch(picker, START);

    const cancelled = await harness.press(unsure, CANCEL);

    expect(cancelled.text).toContain(MAY_RUN);
  });

  it('warns that a thread may exist when the sign-in expires after a lost answer', async () => {
    const picker = await open();
    bench.t3.failNext(LAUNCH, { type: 'drop-after-run' });
    bench.t3.failNext('t3_thread_list', { type: 'http-status', status: 401, run: false });
    const refused = await harness.launch(picker, START);
    expect(refused.text).toContain('t3-sign-in');
    expect(bench.t3.threads).toHaveLength(1);

    const cancelled = await harness.press(refused, CANCEL);

    expect(cancelled.text).toContain(MAY_RUN);
  });

  it('mentions both a thread that exists and one that may exist', async () => {
    await harness.launch(await open(), START);
    const picker = await open();
    bench.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 100 });
    const unsure = await harness.launch(picker, 'Spustiť ďalšie');

    const cancelled = await harness.press(unsure, CANCEL);

    expect(cancelled.text).toContain('Z tejto správy už vzniklo vlákno');
    expect(cancelled.text).toContain('mohol vytvoriť ďalšie');
  });

  it('mentions the thread that already exists', async () => {
    await harness.launch(await open(), START);

    const cancelled = await harness.press(await open(), CANCEL);

    expect(cancelled.text).toBe(`${CANCELLED} Z tejto správy už vzniklo vlákno.`);
  });

  it('keeps the picker and the messages when Discord refuses the answer', async () => {
    await select('70');
    const picker = await open();

    await refuseCancel(picker);

    expect((await select('72')).text).toBe(`${COUNT}: 2`);
    const started = await harness.launch(picker, START);
    expect(started.text).toContain('Vlákno beží');
    expect(bench.launches[0]?.['title']).toBeDefined();
  });

  it('leaves a usable picker when a machine loaded during the refused answer', async () => {
    const { change, gate, loading } = await startLoadingMac(await open());
    harness.discord.override = async () => {
      gate.resolve();
      await delay(300);
      return { status: 404, body: { code: 10062, message: 'Unknown' } };
    };
    await harness.press(loading, CANCEL);
    await expect.poll(() => harness.log.map(({ event }) => event)).toContain('interaction-failed');
    harness.discord.override = () => null;

    const view = await harness.edited(change);

    expect(view.text).not.toContain('Načítavam projekty');
    expect(view.selected('machine')).toBe('Linux');
    expect(view.button(START).disabled).toBe(false);
    const mac = await harness.choose(view, 'machine', 'Mac');
    expect(mac.selected('machine')).toBe('Mac');
  });
});
