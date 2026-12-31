// @vitest-environment jsdom
import type { AgentRun, AgentSourceSnapshot } from '@relay/shared';
import { afterEach, describe, expect, it } from 'vitest';
import {
  isSeen,
  parseSeenRuns,
  prunedSeen,
  seenAfterReading,
  type SeenMemory,
  withOpenedUnread,
  withSeen,
} from '../src/features/next/seen-runs';
import {
  checkSeenRuns,
  markRunOpened,
  reloadSeenRuns,
  SEEN_RUNS_KEY,
} from '../src/features/next/seen-runs-store';
import { agentRun, agentSnapshot, outdated } from './support/agent-bridge';

const NOW = new Date('2026-12-30T10:42:00.000Z');

const at = (minutes: number): string => new Date(NOW.getTime() + minutes * 60_000).toISOString();

const finished = (minutes: number, patch: Partial<AgentRun> = {}): AgentRun =>
  agentRun({ source: 't3', id: 'env/export', state: 'done', updatedAt: at(minutes), ...patch });

const reading = (run: AgentRun, minutes: number): AgentSourceSnapshot[] => [
  agentSnapshot({ source: run.source, runs: [run], checkedAt: at(minutes) }),
];

const opened = (run: AgentRun): SeenMemory => ({
  seen: withSeen([], run, NOW),
  followed: new Set([`${run.source}:${run.id}`]),
});

const afterRestart = ({ seen }: SeenMemory): SeenMemory => ({ seen, followed: new Set() });

const stored = () => parseSeenRuns(window.localStorage.getItem(SEEN_RUNS_KEY));

describe('opened finished runs', () => {
  afterEach(() => {
    window.localStorage.clear();
    reloadSeenRuns();
  });

  it('remembers one record per run', () => {
    const seen = withSeen(withSeen([], finished(-60), NOW), finished(-30), NOW);

    expect(seen).toEqual([{ key: 't3:env/export', finishedAt: at(-30), checkedAt: at(0) }]);
    expect(isSeen(seen, finished(-30))).toBe(true);
    expect(isSeen(seen, finished(-30, { id: 'env/other' }))).toBe(false);
  });

  it('forgets a run as soon as it works, waits or fails again', () => {
    (['working', 'needsMe', 'failed'] as const).forEach((state) => {
      const next = seenAfterReading(opened(finished(-30)), reading(finished(1, { state }), 1));
      expect(next.seen).toEqual([]);
    });
  });

  it('forgets a run that finished again between two readings', () => {
    const memory = seenAfterReading(opened(finished(-30)), reading(finished(-30), 1));

    expect(memory.seen).toHaveLength(1);
    expect(seenAfterReading(memory, reading(finished(1.5), 2)).seen).toEqual([]);
  });

  it('keeps a run whose finish time only moved after a restart', () => {
    const memory = seenAfterReading(opened(finished(-30)), reading(finished(-30), 90));
    const restarted = seenAfterReading(afterRestart(memory), reading(finished(60), 120));

    expect(restarted.seen).toEqual([
      { key: 't3:env/export', finishedAt: at(60), checkedAt: at(120) },
    ]);
    expect(seenAfterReading(restarted, reading(finished(60), 121)).seen).toHaveLength(1);
    expect(seenAfterReading(restarted, reading(finished(121), 122)).seen).toEqual([]);
  });

  it('allows a small move after the last reading and shows a later finish again', () => {
    const restarted = afterRestart(opened(finished(-30)));

    expect(seenAfterReading(restarted, reading(finished(4), 200)).seen).toHaveLength(1);
    expect(seenAfterReading(restarted, reading(finished(40), 200)).seen).toEqual([]);
  });

  it('trusts the exact finish time of Paperclip even after a restart', () => {
    const run = finished(-30, { source: 'paperclip' });
    const again = finished(-10, { source: 'paperclip' });

    expect(seenAfterReading(afterRestart(opened(run)), reading(again, 200)).seen).toEqual([]);
  });

  it('remembers a run opened before its first reading', () => {
    const memory = {
      seen: withOpenedUnread([], 't3:env/export', NOW),
      followed: new Set<string>(),
    };
    const read = (run: AgentRun, minutes: number) =>
      seenAfterReading(memory, reading(run, minutes)).seen;

    expect(read(finished(-30), 1)).toEqual([
      { key: 't3:env/export', finishedAt: at(-30), checkedAt: at(1) },
    ]);
    expect(read(finished(0.5), 1)).toEqual([]);
    expect(read(finished(0.5, { state: 'working' }), 1)).toEqual([]);
    expect(read(finished(-40, { state: 'working' }), -1)).toBe(memory.seen);
  });

  it('learns nothing from old data or from a reading without the run', () => {
    const memory = opened(finished(-30));
    const old = reading(finished(20, { state: 'failed' }), 20).map((item) => outdated(item));

    expect(seenAfterReading(memory, old).seen).toBe(memory.seen);
    expect(seenAfterReading(memory, []).seen).toBe(memory.seen);
  });

  it('forgets records only by their age, however many runs were opened', () => {
    const record = { finishedAt: at(-60), checkedAt: at(-60) };
    const many = Array.from({ length: 1_200 }, (_, index) => ({
      ...record,
      key: `t3:${String(index)}`,
    }));

    expect(prunedSeen(many, NOW)).toHaveLength(1_200);
    expect(prunedSeen(many, new Date(at(24 * 60)))).toEqual([]);
  });

  it('stays on the device, follows the readings and ignores runs that did not finish', () => {
    markRunOpened(finished(-30), NOW);
    markRunOpened(finished(-30, { id: 'env/waiting', state: 'needsMe' }), NOW);
    expect(stored().map(({ key }) => key)).toEqual(['t3:env/export']);

    checkSeenRuns(reading(finished(-30), 10));
    expect(stored().map(({ checkedAt }) => checkedAt)).toEqual([at(10)]);
    checkSeenRuns(reading(finished(11, { state: 'working' }), 11));
    expect(stored()).toEqual([]);
  });

  it.each([null, 'nonsense', '{"a":1}', '[{"key":""}]'])('starts empty from %s', (value) => {
    expect(parseSeenRuns(value)).toEqual([]);
  });
});
