import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BridgeHarness, deferred } from './support/bridge-harness';
import { CHANNEL_ID, checkCommand, click, discordMessage } from './support/interactions';
import { launchChoice } from './support/launch-choice';
import { LAPTOP, LOCAL } from './support/memory-agent-directory';
import type { ResponseView } from './support/response-view';

const FIELDS = ['project', 'machine', 'agent', 'action'];

describe('the machine in the picker', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.start();
  });

  afterEach(() => harness.stop());

  const open = (text = 'prosím pozri'): Promise<ResponseView> =>
    harness.send(checkCommand(discordMessage('61', text)));

  const select = (view: ResponseView, field: string, label: string): Promise<ResponseView> =>
    harness.send(click(view.customId(field), [view.value(field, label)]));

  const selected = (view: ResponseView): (string | undefined)[] =>
    FIELDS.map((field) => view.selected(field));

  it('falls back to an online machine when the remembered one is unknown', async () => {
    harness.directory.machineList.reverse();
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

    const view = await select(alpha, 'machine', 'Mac (offline)');

    expect(selected(view)).toEqual([
      'Projekt mac-alpha',
      'Mac (offline)',
      'Claude Opus',
      'Iba skontrolovať',
    ]);
    expect(view.text).not.toContain('Skontroluj');
  });

  it('warns when the other machine does not have the repository', async () => {
    const beta = await select(await open(), 'project', 'Projekt beta');

    const view = await select(beta, 'machine', 'Mac (offline)');

    expect(view.selected('project')).toBeUndefined();
    expect(view.text).toContain('Skontroluj: projekt.');
    expect(view.button('Spustiť').disabled).toBe(true);
  });

  it('disables the start when a machine has no project', async () => {
    harness.directory.projectLists.delete(LOCAL);

    const view = await open();

    expect(view.has('project')).toBe(false);
    expect(view.text).toContain('Na tomto stroji nie je žiadny projekt.');
    expect(view.button('Spustiť').disabled).toBe(true);
    const start = await harness.send(click(view.customId('start')));
    expect(start.has('machine')).toBe(true);
    expect(harness.launcher.requests).toEqual([]);
  });

  it('does not claim that an unreachable machine has no projects', async () => {
    harness.directory.projectLists.delete(LAPTOP);

    const view = await select(await open(), 'machine', 'Mac (offline)');

    expect(view.text).toContain('Stroj nie je dostupný a jeho zoznam zatiaľ nepoznám.');
    expect(view.button('Spustiť').disabled).toBe(true);
  });

  it('does not start with an old project while another machine is loading', async () => {
    const opened = await select(await open(), 'project', 'Projekt alpha');
    const gate = deferred();
    harness.directory.gate = gate.promise;
    const change = click(opened.customId('machine'), [opened.value('machine', 'Mac (offline)')]);
    expect((await harness.send(change)).body).toEqual({ type: 6 });

    const start = await harness.send(click(opened.customId('start')));
    expect(start.text).toContain('Načítavam projekty');
    expect(start.button('Spustiť').disabled).toBe(true);
    expect(harness.launcher.requests).toEqual([]);

    gate.resolve();
    expect((await harness.edited(change)).selected('project')).toBe('Projekt mac-alpha');
  });
});
