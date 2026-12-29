import { beforeEach, describe, expect, it } from 'vitest';
import type { BridgeHarness } from './support/bridge-harness';
import { claude, codex, LiveBench } from './support/live-bench';
import type { ResponseView } from './support/response-view';

describe('the agent and its model in the picker', () => {
  let bench: LiveBench;
  let harness: BridgeHarness;

  beforeEach(async () => {
    bench = await LiveBench.start();
    harness = bench.harness;
  });

  const open = (): Promise<ResponseView> => bench.open();

  const chosen = (view: ResponseView) => [view.selected('agent'), view.selected('model')];

  it('lists each agent once with its company and only its models', async () => {
    bench.t3.state.local.providers.push(
      codex({ providerInstanceId: 'other', driverKind: 'other', displayName: 'Other' }),
    );

    const view = await open();

    expect(view.options('agent').map(({ label, description }) => [label, description])).toEqual([
      ['Claude', 'Anthropic'],
      ['Codex', 'OpenAI'],
      ['Other', undefined],
    ]);
    expect(view.options('model').map(({ label }) => label)).toEqual(['Opus', 'Sonnet']);
    expect(chosen(view)).toEqual(['Claude', 'Opus']);
  });

  it('takes the first model of another agent and starts with the chosen one', async () => {
    await harness.usedBefore();
    const sonnet = await harness.choose(await open(), 'model', 'Sonnet');
    expect(chosen(sonnet)).toEqual(['Claude', 'Sonnet']);

    const codex = await harness.choose(sonnet, 'agent', 'Codex');
    expect(chosen(codex)).toEqual(['Codex', 'GPT']);

    const claude = await harness.choose(codex, 'agent', 'Claude');
    const again = await harness.choose(claude, 'model', 'Sonnet');
    await harness.launch(again, 'Spustiť');
    expect(bench.launches[0]).toMatchObject({
      modelSelection: { instanceId: 'claude', model: 'sonnet' },
    });
  });

  it('keeps a stored model that T3 Code leaves out of its short list', async () => {
    bench.t3.state.local.providers = [claude(), codex({ unlistedModels: [{ id: 'gpt-old' }] })];
    await harness.usedBefore({ instanceId: 'codex', model: 'gpt-old' });

    const view = await open();

    expect(chosen(view)).toEqual(['Codex', 'gpt-old']);
    expect(view.text).not.toContain('Skontroluj');
  });

  it('says whether the model or the whole agent is gone', async () => {
    await harness.usedBefore({ instanceId: 'codex', model: 'gone' });
    const model = await open();
    expect(chosen(model)).toEqual(['Codex', 'GPT']);
    expect(model.text).toContain('Skontroluj: model.');

    await harness.usedBefore({ instanceId: 'gone', model: 'gone' });
    const agent = await open();
    expect(chosen(agent)).toEqual(['Claude', 'Opus']);
    expect(agent.text).toContain('Skontroluj: agent, model.');
    const confirmed = await harness.choose(agent, 'agent', 'Codex');
    expect(confirmed.text).not.toContain('Skontroluj');
  });

  it('finds the same model of the same kind of agent on another machine', async () => {
    bench.mac.providers = [
      claude({ providerInstanceId: 'claude-work', displayName: 'Claude práca' }),
    ];
    const sonnet = await harness.choose(await open(), 'model', 'Sonnet');

    const view = await harness.choose(sonnet, 'machine', 'Mac');

    expect(chosen(view)).toEqual(['Claude práca', 'Sonnet']);
  });
});
