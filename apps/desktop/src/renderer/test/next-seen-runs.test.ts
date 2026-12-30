// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import {
  isSeen,
  MAX_SEEN_RUNS,
  parseSeenRuns,
  prunedSeen,
  withSeen,
} from '../src/features/next/seen-runs';
import {
  reloadSeenRuns,
  rememberOpenedRun,
  SEEN_RUNS_KEY,
} from '../src/features/next/seen-runs-store';
import { agentRun } from './support/agent-bridge';

const NOW = new Date('2026-12-30T10:42:00.000Z');
const HOUR_MS = 60 * 60_000;

const finished = (id: string, hoursAgo: number) =>
  agentRun({
    source: 'hermes',
    id,
    state: 'done',
    updatedAt: new Date(NOW.getTime() - hoursAgo * HOUR_MS).toISOString(),
  });

const stored = () => parseSeenRuns(window.localStorage.getItem(SEEN_RUNS_KEY));

describe('opened finished runs', () => {
  afterEach(() => {
    window.localStorage.clear();
    reloadSeenRuns();
  });

  it('remembers a run together with the time it finished', () => {
    const seen = withSeen([], finished('export', 2), NOW);

    expect(isSeen(seen, finished('export', 2))).toBe(true);
    expect(isSeen(seen, finished('export', 1))).toBe(false);
    expect(isSeen(seen, finished('other', 2))).toBe(false);
  });

  it('keeps one record per run and forgets the ones older than a day', () => {
    const first = withSeen(withSeen([], finished('old', 23), NOW), finished('export', 5), NOW);
    const later = new Date(NOW.getTime() + 2 * HOUR_MS);

    expect(withSeen(first, finished('export', 1), later)).toEqual([
      { key: 'hermes:export', finishedAt: finished('export', 1).updatedAt },
    ]);
  });

  it('never grows over its limit', () => {
    const many = Array.from({ length: MAX_SEEN_RUNS + 20 }, (_, index) => ({
      key: `t3:${String(index)}`,
      finishedAt: finished('any', 1).updatedAt,
    }));

    expect(prunedSeen(many, NOW)).toHaveLength(MAX_SEEN_RUNS);
  });

  it('stays on the device and ignores runs that did not finish', () => {
    rememberOpenedRun(finished('export', 1), NOW);
    rememberOpenedRun({ ...finished('waiting', 1), state: 'needsMe' }, NOW);

    expect(stored().map(({ key }) => key)).toEqual(['hermes:export']);
  });

  it.each([null, 'nonsense', '{"a":1}', '[{"key":""}]'])('starts empty from %s', (value) => {
    expect(parseSeenRuns(value)).toEqual([]);
  });
});
