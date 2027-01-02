import type { AgentSourceKind } from '@relay/shared';
import { useAppContext } from '../../../data/hooks/services-context';
import { useUiStore } from '../../../state/ui-store';
import { OpenRunLabel } from '../../agents/OpenRunLabel';
import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';
import { SeriesBar } from './SeriesBar';
import { currentRunOf } from './series-model';
import { isItemWaiting, useSeriesStore } from './series-store';
import { useKnownWork } from './use-known-work';

export function ListSeriesBar({ source }: { readonly source: AgentSourceKind | null }) {
  const { platform } = useAppContext();
  const known = useKnownWork();
  const selected = useUiStore(({ agentRunKey }) => agentRunKey);
  const series = useSeriesStore((state) => state.series);
  const item = series?.items.find(({ key }) => key === series.current);
  if (
    series === null ||
    item?.run.work !== null ||
    item.run.source !== source ||
    item.key !== selected
  ) {
    return null;
  }
  const run = currentRunOf(known, item.run);
  const { url } = run;
  return (
    <SeriesBar series={series} item={item} waiting={isItemWaiting(item)}>
      {url === null ? null : (
        <ActButton
          meaning={meaningOf('open', url)}
          variant="primary"
          onClick={() => {
            platform.openExternal(url);
          }}
        >
          <OpenRunLabel run={run} />
        </ActButton>
      )}
    </SeriesBar>
  );
}
