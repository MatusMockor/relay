import type { AgentRun } from '@relay/shared';
import { ActButton } from '../agent-work/ActButton';
import { startSeries } from '../agent-work/series/series-store';
import { isOutdated } from './outdated-runs';

export function SeriesButton({ runs }: { readonly runs: readonly AgentRun[] }) {
  const waiting = runs.filter((run) => run.state === 'needsMe' && !isOutdated(run));
  if (waiting.length === 0) {
    return null;
  }
  return (
    <ActButton
      meaning="series"
      variant="ghost"
      className="run-series"
      onClick={() => {
        startSeries(waiting);
      }}
    >
      {`Vybaviť čakajúce (${String(waiting.length)})`}
    </ActButton>
  );
}
