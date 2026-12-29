import { beforeEach, describe, expect, it } from 'vitest';
import { type BridgeHarness, deferred } from './support/bridge-harness';
import { CHANNEL_ID, click } from './support/interactions';
import { launchChoice } from './support/launch-choice';
import { LiveBench } from './support/live-bench';
import type { ResponseView } from './support/response-view';

const FIELDS = ['project', 'machine', 'agent', 'action'];

describe('the machine in the picker', () => {
  let bench: LiveBench;
  let harness: BridgeHarness;

  beforeEach(async () => {
    bench = await LiveBench.start({ bridge: { deferAfterMs: 300 } });
    harness = bench.harness;
  });

  const open = (): Promise<ResponseView> => bench.open();

  const select = (view: ResponseView, field: string, label: string): Promise<ResponseView> =>
    harness.send(click(view.customId(field), [view.value(field, label)]));

  const selected = (view: ResponseView): (string | undefined)[] =>
    FIELDS.map((field) => view.selected(field));

  it('falls back to an online machine when the remembered one is unknown', async () => {
    bench.mac.status = 'unreachable';
    await harness.preferences.remember(
      'discord',
      CHANNEL_ID,
      launchChoice({ environmentId: 'preč' }),
      '2026-12-29T11:00:00.000Z',
    );

    const view = await open();

    expect(view.selected('machine')).toBe('Linux');
    expect(view.text).toContain('Skontroluj: stroj, projekt.');
  });

  it('finds the same repository after the machine changes', async () => {
    const opened = await open();
    const alpha = await select(opened, 'project', 'Projekt alpha');

    const view = await select(alpha, 'machine', 'Mac');

    expect(selected(view)).toEqual(['Projekt mac-alpha', 'Mac', 'Claude', 'Iba skontrolovať']);
    expect(view.text).not.toContain('Skontroluj');
  });

  it('warns when the other machine does not have the repository', async () => {
    const beta = await select(await open(), 'project', 'Projekt beta');

    const view = await select(beta, 'machine', 'Mac');

    expect(view.selected('project')).toBeUndefined();
    expect(view.text).toContain('Skontroluj: projekt.');
    expect(view.button('Spustiť').disabled).toBe(true);
  });

  it('disables the start when a machine has no project', async () => {
    bench.t3.state.local.projects = [];

    const view = await open();

    expect(view.has('project')).toBe(false);
    expect(view.text).toContain('Na tomto stroji nie je žiadny projekt.');
    expect(view.button('Spustiť').disabled).toBe(true);
    const start = await harness.send(click(view.customId('start')));
    expect(start.has('machine')).toBe(true);
    expect(bench.launches).toEqual([]);
  });

  it('does not claim that an unreachable machine has no projects', async () => {
    bench.mac.status = 'unreachable';

    const view = await select(await open(), 'machine', 'Mac (offline)');

    expect(view.text).toContain('Stroj nie je dostupný a jeho zoznam zatiaľ nepoznám.');
    expect(view.button('Spustiť').disabled).toBe(true);
  });

  it('does not start with an old project while another machine is loading', async () => {
    const opened = await select(await open(), 'project', 'Projekt alpha');
    const gate = deferred();
    bench.mac.gate = gate.promise;
    const change = click(opened.customId('machine'), [opened.value('machine', 'Mac')]);
    expect((await harness.send(change)).body).toEqual({ type: 6 });

    const start = await harness.send(click(opened.customId('start')));
    expect(start.text).toContain('Načítavam projekty');
    expect(start.button('Spustiť').disabled).toBe(true);
    expect(bench.launches).toEqual([]);

    gate.resolve();
    expect((await harness.edited(change)).selected('project')).toBe('Projekt mac-alpha');
  });
});
