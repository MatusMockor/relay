import { T3ClientError } from '@relay/agent-launch';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BridgeHarness, deferred } from './support/bridge-harness';
import { checkCommand, click, discordMessage } from './support/interactions';
import type { ResponseView } from './support/response-view';

const REFRESH = 'Obnoviť zoznam';
const INCOMPLETE = 'Zoznam strojov nemusí byť úplný';
const STALE = 'Zoznam strojov je starší';

describe('a list of machines T3 Code did not verify', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.usedBefore();
    await harness.start();
  });

  afterEach(() => harness.stop());

  const open = (): Promise<ResponseView> =>
    harness.send(checkCommand(discordMessage('61', 'prosím pozri')));

  const openIncomplete = (): Promise<ResponseView> => {
    const machines = harness.directory.machineList;
    harness.directory.refreshed = { certainty: 'verified', machines };
    harness.directory.machineList = machines.filter(({ isLocal }) => isLocal);
    harness.directory.certainty = 'incomplete';
    return open();
  };

  it.each([
    ['incomplete', INCOMPLETE],
    ['stale', STALE],
  ] as const)('warns about a list that is %s and still allows a start', async (state, text) => {
    harness.directory.certainty = state;

    const view = await open();

    expect(view.text).toContain(text);
    expect(view.button(REFRESH).disabled).toBe(false);
    expect((await harness.launch(view, 'Spustiť')).text).toContain('Vlákno beží');
  });

  it('says nothing about a verified list', async () => {
    const view = await open();

    expect(view.text).not.toContain('Zoznam strojov');
    expect(view.has('refresh')).toBe(false);
  });

  it('loads the missing machines and keeps the choice', async () => {
    const alpha = await harness.choose(await openIncomplete(), 'project', 'Projekt alpha');
    const changed = await harness.choose(alpha, 'action', 'Navrhnúť opravu');

    const view = await harness.press(changed, REFRESH);

    expect(view.options('machine').map(({ label }) => label)).toEqual(['Linux', 'Mac (offline)']);
    expect(view.selected('project')).toBe('Projekt alpha');
    expect(view.selected('action')).toBe('Navrhnúť opravu');
    expect(view.text).not.toContain('Zoznam strojov');
    expect(view.has('refresh')).toBe(false);
  });

  it('asks for another machine when the chosen one is gone', async () => {
    harness.directory.certainty = 'stale';
    const opened = await open();
    const [, laptop] = harness.directory.machineList;
    harness.directory.refreshed = { certainty: 'verified', machines: laptop ? [laptop] : [] };

    const view = await harness.press(opened, REFRESH);

    expect(view.selected('machine')).toBeUndefined();
    expect(view.text).toContain('Vybraný stroj už nie je v zozname. Vyber iný stroj.');
    expect(view.button('Spustiť').disabled).toBe(true);
    expect(view.button('Spustiť a zapamätať pre tento kanál').disabled).toBe(true);
    const refused = await harness.send(click(view.customId('start')));
    expect(refused.text).toContain('Vyber iný stroj.');
    expect(harness.launcher.requests).toEqual([]);

    const chosen = await harness.choose(refused, 'machine', 'Mac (offline)');
    expect(chosen.text).not.toContain('Vyber iný stroj.');
    expect(chosen.text).toContain('Skontroluj: projekt.');
    const complete = await harness.choose(chosen, 'project', 'Projekt mac-alpha');
    expect(complete.button('Spustiť').disabled).toBe(false);
  });

  it('keeps the picker when the refresh fails and asks for a sign-in when needed', async () => {
    const opened = await openIncomplete();
    harness.directory.failure = new Error('down');
    const failed = await harness.press(opened, REFRESH);
    expect(failed.text).toContain(INCOMPLETE);
    expect(failed.selected('project')).toBe('Projekt beta');

    harness.directory.failure = new T3ClientError({ kind: 'sign-in-required' }, 'revoked');
    const signedOut = await harness.press(failed, REFRESH);

    expect(signedOut.text).toContain('`bin/agent-bridge t3-sign-in`');
  });

  it('answers in time and does not undo a change made during the refresh', async () => {
    const opened = await openIncomplete();
    const gate = deferred();
    harness.directory.gate = gate.promise;
    const refresh = click(opened.button(REFRESH).custom_id ?? '');
    expect((await harness.send(refresh)).body).toEqual({ type: 6 });

    await harness.choose(opened, 'action', 'Navrhnúť opravu');
    gate.resolve();

    const view = await harness.edited(refresh);
    expect(view.selected('action')).toBe('Navrhnúť opravu');
    expect(view.options('machine')).toHaveLength(2);
  });

  it('cannot cancel the loading of another machine', async () => {
    harness.directory.certainty = 'stale';
    const opened = await open();
    const gate = deferred();
    harness.directory.gate = gate.promise;
    const change = click(opened.customId('machine'), [opened.value('machine', 'Mac (offline)')]);
    await harness.send(change);
    const loading = await harness.send(click(opened.customId('start')));
    expect(loading.button(REFRESH).disabled).toBe(true);

    await harness.press(loading, REFRESH);
    gate.resolve();

    expect((await harness.edited(change)).selected('machine')).toBe('Mac (offline)');
  });
});
