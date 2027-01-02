// @vitest-environment jsdom
import type { AgentRun } from '@relay/shared';
import { afterEach, describe, expect, it } from 'vitest';
import {
  postponedAfterReading,
  postponedRecord,
  type PostponedRuns,
  tomorrowMorning,
  withPostponedRun,
} from '../src/features/agents/postponed/postponed-runs';
import {
  POSTPONED_RUNS_KEY,
  postponeRun,
  reloadPostponedRuns,
  restoreRun,
  usePostponedStore,
} from '../src/features/agents/postponed/postponed-store';
import { agentRun, agentSnapshot, outdated } from './support/agent-bridge';

const NOW = new Date(2027, 0, 2, 13, 50);

const at = (minutes: number): Date => new Date(NOW.getTime() + minutes * 60_000);

const run = (patch: Partial<AgentRun> = {}): AgentRun =>
  agentRun({
    source: 'paperclip',
    id: 'task',
    state: 'needsMe',
    need: { kind: 'question', text: 'Ktorú farbu použiť?', expiresAt: null },
    updatedAt: at(-30).toISOString(),
    ...patch,
  });

const failed = (patch: Partial<AgentRun> = {}): AgentRun =>
  run({ state: 'failed', need: null, detail: 'Vypršal čas', ...patch });

const reading = (item: AgentRun, minutes: number) => [
  agentSnapshot({ source: item.source, runs: [item], checkedAt: at(minutes).toISOString() }),
];

const aside = (item: AgentRun, until: Date | null = tomorrowMorning(NOW)): PostponedRuns =>
  withPostponedRun([], item, until, NOW);

describe('runs put aside', () => {
  afterEach(() => {
    window.localStorage.clear();
    reloadPostponedRuns();
  });

  it('come back at eight the next morning', () => {
    const until = tomorrowMorning(NOW);

    expect([until.getDate(), until.getHours(), until.getMinutes()]).toEqual([3, 8, 0]);
    expect(postponedRecord(aside(run()), run(), new Date(until.getTime() - 1))).not.toBeNull();
    expect(postponedRecord(aside(run()), run(), until)).toBeNull();
    expect(postponedAfterReading(aside(run()), reading(run(), 0), until)).toEqual([]);
  });

  it.each<[string, AgentRun, AgentRun]>([
    [
      'asks something else',
      run(),
      run({ need: { kind: 'question', text: 'Aký veľký nápis?', expiresAt: null } }),
    ],
    ['moved on', run(), run({ updatedAt: at(1).toISOString() })],
    ['works again', run(), run({ state: 'working', need: null })],
    ['failed again', failed(), failed({ updatedAt: at(1).toISOString() })],
    ['failed differently', failed(), failed({ detail: 'Rozpočet je vyčerpaný' })],
  ])('come back once the run %s', (_, before, after) => {
    const records = aside(before, null);

    expect(postponedRecord(records, after, at(2))).toBeNull();
    expect(postponedAfterReading(records, reading(after, 2), at(2))).toEqual([]);
  });

  it('stay aside while the source is silent, reads the same or leaves the run out', () => {
    const records = aside(failed(), null);
    const old = reading(failed({ state: 'working' }), 2).map((item) => outdated(item));

    expect(postponedAfterReading(records, old, at(2))).toBe(records);
    expect(postponedAfterReading(records, [], at(2))).toBe(records);
    const later = postponedAfterReading(records, reading(failed(), 90), at(90));
    expect(postponedRecord(later, failed(), at(90))).not.toBeNull();
  });

  it('stay aside when T3 Code only moves the time of an old failure a little', () => {
    const before = failed({ source: 't3' });
    const records = aside(before, null);

    expect(
      postponedRecord(records, { ...before, updatedAt: at(4).toISOString() }, at(5)),
    ).not.toBeNull();
    expect(
      postponedRecord(records, { ...before, updatedAt: at(40).toISOString() }, at(41)),
    ).toBeNull();
  });

  it('are remembered on the device without the text and can be restored', () => {
    postponeRun(run(), null, NOW);
    const stored = window.localStorage.getItem(POSTPONED_RUNS_KEY) ?? '';
    expect(stored).toContain('paperclip:task');
    expect(stored).not.toContain('farbu');

    reloadPostponedRuns();
    expect(usePostponedStore.getState().records).toHaveLength(1);
    restoreRun('paperclip:task');
    reloadPostponedRuns();
    expect(usePostponedStore.getState().records).toEqual([]);
  });

  it('start empty from a broken memory', () => {
    window.localStorage.setItem(POSTPONED_RUNS_KEY, '[{"key":""}]');
    reloadPostponedRuns();

    expect(usePostponedStore.getState().records).toEqual([]);
  });

  it('keeps a hidden failure while the service only says that nothing runs', () => {
    const broken = failed({ source: 'hermes' });
    const idle = failed({ source: 'hermes', state: 'done', detail: null, ending: 'idle' });
    const kept = postponedAfterReading(aside(broken, null), reading(idle, 5), at(5));

    expect(postponedRecord(kept, broken, at(10))).not.toBeNull();
    const again = { ...idle, updatedAt: at(30).toISOString() };
    expect(postponedAfterReading(kept, reading(again, 31), at(31))).toEqual([]);
  });
});
