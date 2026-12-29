import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BridgeHarness } from './support/bridge-harness';
import { checkCommand, discordMessage } from './support/interactions';
import { LAPTOP, launchAgent } from './support/memory-agent-directory';
import type { ResponseView } from './support/response-view';

describe('the agent and its model in the picker', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.start();
  });

  afterEach(() => harness.stop());

  const open = (): Promise<ResponseView> =>
    harness.send(checkCommand(discordMessage('61', 'prosím pozri')));

  const chosen = (view: ResponseView) => [view.selected('agent'), view.selected('model')];

  it('lists each agent once with its company and only its models', async () => {
    harness.directory.agentList.push(launchAgent('antigravity', 'gem'));

    const view = await open();

    expect(view.options('agent').map(({ label, description }) => [label, description])).toEqual([
      ['Claude', 'Anthropic'],
      ['Codex', 'OpenAI'],
      ['Antigravity', undefined],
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
    expect(harness.launcher.requests[0]?.choice).toMatchObject({
      instanceId: 'claude',
      model: 'sonnet',
    });
  });

  it('keeps a stored model that T3 Code leaves out of its short list', async () => {
    harness.directory.unlistedAgents = [launchAgent('codex', 'gpt-old')];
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
    harness.directory.agentLists.set(LAPTOP, [
      launchAgent('claude-work', 'opus', { driverKind: 'claude', provider: 'Claude práca' }),
      launchAgent('claude-work', 'sonnet', { driverKind: 'claude', provider: 'Claude práca' }),
    ]);
    const sonnet = await harness.choose(await open(), 'model', 'Sonnet');

    const view = await harness.choose(sonnet, 'machine', 'Mac (offline)');

    expect(chosen(view)).toEqual(['Claude práca', 'sonnet']);
  });
});
