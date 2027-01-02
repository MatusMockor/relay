import type { AgentRun } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { runNote } from '../src/features/agents/run-note';
import { runsInState } from '../src/features/agents/run-order';
import { waitingRunsOf } from '../src/features/agents/use-waiting-runs';
import { agentRun, agentSnapshot, outdated } from './support/agent-bridge';

const NOW = new Date(2027, 0, 2, 13, 50);

const at = (minutes: number): string => new Date(NOW.getTime() + minutes * 60_000).toISOString();

const need = (minutes: number): AgentRun['need'] => ({
  kind: 'permission',
  text: null,
  expiresAt: at(minutes),
});

const waiting = (
  source: AgentRun['source'],
  id: string,
  minutes: number,
  patch: Partial<AgentRun> = {},
): AgentRun => agentRun({ source, id, state: 'needsMe', updatedAt: at(minutes), ...patch });

const overview = [
  agentSnapshot({
    source: 't3',
    checkedAt: at(0),
    runs: [waiting('t3', 'newest', -1), waiting('t3', 'urgent', -5, { urgent: true })],
  }),
  agentSnapshot({
    source: 'hermes',
    checkedAt: at(-1),
    runs: [
      waiting('hermes', 'ends-later', -2, { need: need(20) }),
      waiting('hermes', 'ends-first', -1, { need: need(4) }),
      waiting('hermes', 'ended', -3, { need: need(-2) }),
    ],
  }),
  agentSnapshot({
    source: 'paperclip',
    checkedAt: at(0),
    runs: [
      waiting('paperclip', 'oldest', -900),
      waiting('paperclip', 'ends-next-week', -30, { need: need(9_000) }),
    ],
  }),
];

const idsOf = (runs: readonly AgentRun[]) => runs.map(({ id }) => id);

describe('the order of runs', () => {
  it('starts with what ends soon, then the urgent and then the oldest of all sources', () => {
    expect(idsOf(runsInState(overview, 'needsMe'))).toEqual([
      'ends-first',
      'ends-later',
      'urgent',
      'oldest',
      'ends-next-week',
      'ended',
      'newest',
    ]);
  });

  it('puts a critical silence above newer work', () => {
    const working = (id: string, minutes: number, quiet: AgentRun['quiet']) =>
      agentRun({ source: 'paperclip', id, updatedAt: at(minutes), quiet });
    const runs = [
      working('fresh', -1, null),
      working('quiet', -8, { since: at(-8), level: 'suspicious' }),
      working('silent', -40, { since: at(-40), level: 'critical' }),
    ];

    expect(idsOf(runsInState([agentSnapshot({ source: 'paperclip', runs })], 'working'))).toEqual([
      'silent',
      'fresh',
      'quiet',
    ]);
  });

  it('offers only fresh runs that were not put aside', () => {
    const mixed = overview.map((item) => (item.source === 'hermes' ? outdated(item) : item));

    expect(idsOf(waitingRunsOf(mixed, new Set(['paperclip:oldest'])))).toEqual([
      'urgent',
      'ends-next-week',
      'newest',
    ]);
  });
});

describe('the second text of a run', () => {
  const noteOf = (patch: Partial<AgentRun>) => {
    const { text, rest } = runNote(agentRun({ source: 'paperclip', id: 'run', ...patch }), NOW);
    return [text, ...rest].join(' | ');
  };

  it.each<[string, Partial<AgentRun>, string]>([
    [
      'a question with a deadline',
      {
        state: 'needsMe',
        agent: 'Robin',
        need: { kind: 'question', text: 'Ktorú farbu použiť?', expiresAt: at(15) },
      },
      'Otázka: Ktorú farbu použiť? | do 14:05 | Robin',
    ],
    [
      'a wait without a known kind',
      { state: 'needsMe', detail: 'Blokuje 3 úlohy.' },
      'Blokuje 3 úlohy.',
    ],
    [
      'a failure',
      { state: 'failed', agent: 'Robin', detail: 'Robin - Vypršal čas' },
      'Zlyhalo: vypršal čas | Robin',
    ],
    [
      'a silent run that tries again',
      {
        agent: 'Robin',
        detail: 'Robin',
        attempt: 3,
        startedAt: at(-60),
        quiet: { since: at(-18), level: 'suspicious' },
      },
      'Ticho 18 min | Pokus 3 | Robin',
    ],
    ['a run at work', { startedAt: at(-42) }, 'Pracuje 42 min'],
    ['a Hermes run at work', { source: 'hermes', startedAt: at(-42) }, ''],
    [
      'old data',
      { startedAt: at(-42), outdatedSince: at(-5), quiet: { since: at(-18), level: 'critical' } },
      '',
    ],
    ['a stopped run', { state: 'done', ending: 'stopped' }, 'Zastavené'],
    ['a finished run', { state: 'done', ending: 'finished', agent: 'Robin' }, ' | Robin'],
  ])('describes %s', (_, patch, words) => {
    expect(noteOf(patch)).toBe(words);
  });
});
