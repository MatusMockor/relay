import { describe, expect, it } from 'vitest';
import { type LaunchAgent, matchModel, modelWishes, proposeModel, proposeModelOf } from '../src';
import { launchRequest } from './support';

const agent = (instanceId: string, driverKind: string, model: string): LaunchAgent => ({
  instanceId,
  driverKind,
  provider: instanceId,
  vendor: null,
  model,
  modelName: model,
  label: `${instanceId} - ${model}`,
});

const small = agent('first', 'one', 'small');
const large = agent('first', 'one', 'large');
const other = agent('second', 'two', 'other');
const agents = [small, large, other];

const wish = (instanceId: string, driverKind: string | null, model: string) => ({
  instanceId,
  driverKind,
  model,
});

describe('the proposed model', () => {
  it('prefers the channel, then the default and then the last used one', () => {
    const { choice } = launchRequest();
    const remembered = { ...choice, instanceId: 'second', model: 'other' };
    const defaultModel = wish('first', 'one', 'large');
    const lastUsed = { ...choice, instanceId: 'first', model: 'small' };
    const proposed = (wishes: Parameters<typeof modelWishes>[0]) =>
      proposeModel(agents, modelWishes(wishes)).agent;

    expect(proposed({ remembered, defaultModel, lastUsed })).toBe(other);
    expect(proposed({ remembered: null, defaultModel, lastUsed })).toBe(large);
    expect(proposed({ remembered: null, defaultModel: null, lastUsed })).toBe(small);
    expect(proposed({ remembered: null, defaultModel: null, lastUsed: null })).toBe(small);
  });

  it('matches the same installation first and then the same kind of agent', () => {
    const copy = agent('copy', 'one', 'large');

    expect(matchModel([copy, large], wish('first', 'one', 'large'))).toBe(large);
    expect(matchModel([copy, other], wish('first', 'one', 'large'))).toBe(copy);
    expect(matchModel([copy, other], wish('first', null, 'large'))).toBeNull();
  });

  it.each([
    [
      'the next wish',
      [wish('x', 'x', 'gone'), wish('second', 'two', 'other')],
      other,
      ['agent', 'model'],
    ],
    ['another model of the agent', [wish('first', null, 'gone')], small, ['model']],
    ['the first model', [wish('gone', null, 'gone')], small, ['agent', 'model']],
  ] as const)('falls back to %s and says what it replaced', (_name, wishes, expected, replaced) => {
    expect(proposeModel(agents, wishes)).toEqual({ agent: expected, replaced });
  });

  it('proposes nothing without agents', () => {
    expect(proposeModel([], []).agent).toBeNull();
    expect(proposeModel([], [wish('first', null, 'small')]).agent).toBeNull();
  });

  it('takes the default of a chosen agent, else its first model', () => {
    expect(proposeModelOf(agents, large, wish('first', 'one', 'large'))).toBe(large);
    expect(proposeModelOf(agents, large, wish('second', 'two', 'other'))).toBe(small);
    expect(proposeModelOf(agents, other, null)).toBe(other);
  });
});
