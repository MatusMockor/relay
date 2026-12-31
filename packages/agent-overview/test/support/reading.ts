import { type AgentRun, AgentSourceSnapshotSchema } from '@relay/shared/domain';
import { expect } from 'vitest';
import { type AgentSource, AgentSourceCollector } from '../../src';

export const NOW = new Date('2026-01-02T09:00:00.000Z');
export const RECENT = '2026-01-02T08:00:00.000Z';
export const OLD = '2025-12-20T08:00:00.000Z';
export const EXPIRED = '2025-12-19T08:00:00.000Z';

export const readSource = async (source: AgentSource) => {
  const snapshot = await new AgentSourceCollector({ now: () => NOW }).collect(source);
  expect(AgentSourceSnapshotSchema.safeParse(snapshot).success).toBe(true);
  return snapshot;
};

export const statesByTitle = (runs: readonly AgentRun[]) =>
  Object.fromEntries(runs.map((run) => [run.title, run.state]));
