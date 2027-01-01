import { describeError } from '@relay/client';
import type { AgentOverview, AgentRun } from '@relay/shared';
import type { AgentOverviewClient } from '../../agents/agent-overview-client';
import { runKeyOf } from '../../agents/run-key';
import { SOURCE_NAME } from '../../agents/source-meta';
import type { AgentAttempt } from '../state/new-work-draft';
import { newWork, showCheck } from '../state/new-work-store';

const CLOCK_DRIFT_MS = 60_000;

export const runKeysOf = (overview: AgentOverview): string[] =>
  overview.flatMap(({ runs }) => runs).map(runKeyOf);

export const runsSince = (
  { source, sentAt, knownRuns }: AgentAttempt,
  overview: AgentOverview,
): AgentRun[] => {
  const since = Date.parse(sentAt) - CLOCK_DRIFT_MS;
  return overview
    .filter((snapshot) => snapshot.source === source)
    .flatMap(({ runs }) => runs)
    .filter(
      (run) =>
        run.work !== null &&
        Date.parse(run.updatedAt) >= since &&
        !knownRuns.includes(runKeyOf(run)),
    );
};

export const checkAgentWork = async (
  client: Pick<AgentOverviewClient, 'refresh'>,
): Promise<void> => {
  const { attempt, phase } = newWork();
  if (attempt === null || attempt.source === 't3' || phase.kind !== 'uncertain') {
    return;
  }
  if (phase.check.kind === 'checking') {
    return;
  }
  showCheck({ kind: 'checking' });
  try {
    const overview = await client.refresh();
    const snapshot = overview.find(({ source }) => source === attempt.source);
    if (snapshot?.status !== 'ok') {
      const name = SOURCE_NAME[attempt.source];
      showCheck({ kind: 'failed', message: snapshot?.detail ?? `${name} teraz neodpovedá.` });
      return;
    }
    showCheck({ kind: 'done', found: runsSince(attempt, overview) });
  } catch (error) {
    showCheck({ kind: 'failed', message: describeError(error) });
  }
};
