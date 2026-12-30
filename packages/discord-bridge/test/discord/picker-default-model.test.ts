import { beforeEach, describe, expect, it } from 'vitest';
import type { BridgeHarness } from './support/bridge-harness';
import { CHANNEL_ID } from './support/interactions';
import { launchChoice } from './support/launch-choice';
import { claude, codex, LiveBench } from './support/live-bench';
import type { ResponseView } from './support/response-view';

const SET_DEFAULT = 'Nastaviť model ako predvolený';
const MARKED = 'Sonnet (predvolený)';
const SONNET = { instanceId: 'claude', driverKind: 'claudeAgent', model: 'sonnet' };

describe('the default model', () => {
  let bench: LiveBench;
  let harness: BridgeHarness;

  beforeEach(async () => {
    bench = await LiveBench.start();
    harness = bench.harness;
    await harness.usedBefore({ instanceId: 'codex', model: 'gpt' });
  });

  const open = (): Promise<ResponseView> => bench.open();

  const chosen = (view: ResponseView) => [view.selected('agent'), view.selected('model')];

  it('is set in the picker, marked in the list and used next time', async () => {
    const claude = await harness.choose(await open(), 'agent', 'Claude');
    const sonnet = await harness.choose(claude, 'model', 'Sonnet');

    const saved = await harness.press(sonnet, SET_DEFAULT);

    expect(chosen(saved)).toEqual(['Claude', MARKED]);
    expect(saved.has('set-default')).toBe(false);
    await expect(harness.defaultModels.find()).resolves.toEqual(SONNET);
    expect(chosen(await open())).toEqual(['Claude', MARKED]);
  });

  it('gives way only to the choice of the channel', async () => {
    await harness.defaultModels.save(SONNET);
    expect(chosen(await open())).toEqual(['Claude', MARKED]);

    const remembered = launchChoice({ instanceId: 'claude', model: 'opus', action: 'fix' });
    await harness.preferences.remember(
      'discord',
      CHANNEL_ID,
      remembered,
      '2026-12-29T11:00:00.000Z',
    );
    const view = await open();
    expect(chosen(view)).toEqual(['Claude', 'Opus']);
    expect(view.selected('project')).toBe('Projekt alpha');
    expect(view.options('model').map(({ label }) => label)).toEqual(['Opus', MARKED]);
  });

  it('is the model of its agent when the agent changes', async () => {
    await harness.defaultModels.save(SONNET);
    const codex = await harness.choose(await open(), 'agent', 'Codex');

    const claude = await harness.choose(codex, 'agent', 'Claude');

    expect(chosen(claude)).toEqual(['Claude', MARKED]);
  });

  it('falls back to the last used one and says so when a machine does not have it', async () => {
    await harness.defaultModels.save({ ...SONNET, instanceId: 'gone', driverKind: 'gone' });

    const view = await open();

    expect(chosen(view)).toEqual(['Codex', 'GPT']);
    expect(view.text).toContain('Skontroluj: agent, model.');
  });

  it('comes back on a machine that has it', async () => {
    bench.mac.providers = [
      claude({ providerInstanceId: 'claude-work', displayName: 'Claude práca' }),
    ];
    bench.t3.state.local.providers = [codex()];
    await harness.defaultModels.save(SONNET);
    const fallback = await open();
    expect(chosen(fallback)).toEqual(['Codex', 'GPT']);

    const mac = await harness.choose(fallback, 'machine', 'Mac');

    expect(chosen(mac)).toEqual(['Claude práca', MARKED]);
    expect(mac.text).not.toContain('Skontroluj: agent');
  });

  it('does not replace a model the owner picked by hand on another machine', async () => {
    await harness.defaultModels.save(SONNET);
    const codex = await harness.choose(await open(), 'agent', 'Codex');

    const mac = await harness.choose(codex, 'machine', 'Mac');

    expect(chosen(mac)).toEqual(['Codex', 'GPT']);
  });

  it('says when it could not be saved', async () => {
    harness.defaultModels.refusal = new Error('disk full');

    const view = await harness.press(await open(), SET_DEFAULT);

    expect(view.text).toContain('Predvolený model sa nepodarilo uložiť.');
    expect(view.has('set-default')).toBe(true);
    expect(harness.log).toContainEqual(
      expect.objectContaining({ event: 'persistence-failed', step: 'default-model' }),
    );
  });

  it('keeps its mark visible behind a long name', async () => {
    bench.t3.state.local.providers = [
      claude({ models: [{ id: 'sonnet', label: 'm'.repeat(300) }] }),
    ];
    await harness.defaultModels.save(SONNET);

    const [option] = (await open()).options('model');

    expect(option?.label).toHaveLength(100);
    expect(option?.label).toMatch(/ \(predvolený\)$/);
  });
});
