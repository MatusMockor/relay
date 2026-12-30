import { describe, expect, it } from 'vitest';
import { agentAttention } from '../src/features/agents/agent-attention';
import { applyOverviewEvent } from '../src/features/agents/agent-overview-cache';
import { agentRun, agentSnapshot } from './support/agent-bridge';

const t3 = agentSnapshot({
  source: 't3',
  runs: [
    agentRun({ source: 't3', id: 'done', state: 'done' }),
    agentRun({ source: 't3', id: 'busy', state: 'working' }),
  ],
});
const paperclip = agentSnapshot({
  source: 'paperclip',
  runs: [agentRun({ source: 'paperclip', id: 'broken', state: 'failed' })],
});
const hermes = agentSnapshot({
  source: 'hermes',
  runs: [agentRun({ source: 'hermes', id: 'question', state: 'needsMe' })],
});

describe('agent attention', () => {
  it('names the most urgent state of one source or of all of them', () => {
    const overview = [t3, hermes, paperclip];

    expect(agentAttention(overview, 't3')).toBe('working');
    expect(agentAttention(overview, 'hermes')).toBe('needsMe');
    expect(agentAttention(overview, 'paperclip')).toBe('failed');
    expect(agentAttention(overview, null)).toBe('needsMe');
    expect(agentAttention([t3, paperclip], null)).toBe('failed');
  });

  it('stays quiet about finished runs and sources without runs', () => {
    const finished = agentSnapshot({
      source: 't3',
      runs: [agentRun({ source: 't3', id: 'done', state: 'done' })],
    });

    expect(agentAttention([finished], 't3')).toBeNull();
    expect(agentAttention([finished], 'hermes')).toBeNull();
    expect(agentAttention([], null)).toBeNull();
  });

  it('does not claim that an unreachable source works but keeps its open question', () => {
    expect(agentAttention([{ ...t3, status: 'offline' }], 't3')).toBeNull();
    expect(agentAttention([{ ...hermes, status: 'offline' }], 'hermes')).toBe('needsMe');
  });
});

describe('agent overview cache', () => {
  it('replaces, removes and clears the sources', () => {
    const offline = agentSnapshot({ source: 't3', status: 'offline' });

    expect(
      applyOverviewEvent([t3, paperclip], { type: 'source.changed', snapshot: offline }),
    ).toEqual([offline, paperclip]);
    expect(
      applyOverviewEvent([t3, paperclip], { type: 'source.changed', snapshot: hermes }),
    ).toEqual([t3, hermes, paperclip]);
    expect(
      applyOverviewEvent([t3, paperclip], { type: 'source.removed', source: 'paperclip' }),
    ).toEqual([t3]);
    expect(applyOverviewEvent([t3], { type: 'reset' })).toEqual([]);
    expect(applyOverviewEvent(undefined, { type: 'reset' })).toBeUndefined();
  });
});
