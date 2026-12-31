import type { AgentSourceSnapshot, DiscordCheck } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import {
  type DiscordCheckState,
  joinDiscordCheck,
} from '../src/features/discord-checks/discord-check-state';
import { agentRun, agentSnapshot } from './support/agent-bridge';
import { ENVIRONMENT, failedCheck, startedCheck } from './support/discord-checks';

const NOW = new Date('2026-12-29T12:00:00.000Z');

const t3With = (input: Partial<AgentSourceSnapshot> = {}): AgentSourceSnapshot =>
  agentSnapshot({
    source: 't3',
    runs: [
      agentRun({ source: 't3', id: 'env-2/thread-1', state: 'done' }),
      agentRun({ source: 't3', id: `${ENVIRONMENT}/thread-1`, state: 'needsMe' }),
    ],
    ...input,
  });

const stateOf = (
  check: DiscordCheck,
  overview: readonly AgentSourceSnapshot[],
): DiscordCheckState => joinDiscordCheck(check, [...overview], NOW).state;

describe('a check joined with its run', () => {
  it('takes the run with the same environment and thread', () => {
    const joined = joinDiscordCheck(startedCheck('thread-1'), [t3With()], NOW);

    expect(joined.run?.id).toBe(`${ENVIRONMENT}/thread-1`);
    expect(joined.state).toBe('needsMe');
  });

  it.each(['working', 'needsMe', 'failed', 'done'] as const)('is %s like its run', (state) => {
    const runs = [agentRun({ source: 't3', id: `${ENVIRONMENT}/thread-1`, state })];

    expect(stateOf(startedCheck('thread-1'), [t3With({ runs })])).toBe(state);
  });

  it('never takes a run of another source', () => {
    const run = agentRun({ source: 'hermes', id: `${ENVIRONMENT}/thread-1`, state: 'done' });
    const hermes = agentSnapshot({ source: 'hermes', runs: [run] });

    expect(stateOf(startedCheck('thread-1'), [hermes])).toBe('unknown');
  });

  it.each(['offline', 'signInRequired', 'notConfigured'] as const)(
    'is unknown while T3 Code is %s, also with older runs',
    (status) => {
      expect(stateOf(startedCheck('thread-1'), [t3With({ status })])).toBe('unknown');
    },
  );

  it('keeps the last state of a machine that is offline and marks it as older', () => {
    const run = agentRun({ source: 't3', id: `${ENVIRONMENT}/thread-1`, state: 'working' });
    const outdated = { ...run, outdatedSince: '2026-12-29T09:30:00.000Z' };
    const joined = (current: typeof run) =>
      joinDiscordCheck(startedCheck('thread-1'), [t3With({ runs: [current] })], NOW);

    expect(joined(outdated)).toMatchObject({ state: 'working', outdated: true });
    expect(joined(run)).toMatchObject({ state: 'working', outdated: false });
  });

  it('is unknown when the thread is no longer in the overview', () => {
    expect(stateOf(startedCheck('thread-9'), [t3With()])).toBe('unknown');
  });

  it('is working when it started after the last look at T3 Code', () => {
    const check = startedCheck('thread-9', { startedAt: '2026-12-29T10:00:01.000Z' });

    expect(stateOf(check, [t3With()])).toBe('working');
  });

  it('is failed when no thread was started, whatever T3 Code says', () => {
    expect(stateOf(failedCheck('a'), [])).toBe('failed');
    expect(stateOf(failedCheck('a'), [t3With()])).toBe('failed');
  });

  it('is working while the launch still waits for an answer', () => {
    const launching = (startedAt: string) =>
      failedCheck('a', { reason: 'uncertain' }, { startedAt });

    expect(stateOf(launching('2026-12-29T11:59:00.000Z'), [t3With()])).toBe('working');
    expect(stateOf(launching('2026-12-29T11:57:00.000Z'), [t3With()])).toBe('failed');
  });
});
