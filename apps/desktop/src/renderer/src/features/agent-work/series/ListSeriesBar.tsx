import type { AgentSourceKind } from '@relay/shared';
import { Button } from '@relay/ui';
import { useAppContext } from '../../../data/hooks/services-context';
import { OpenRunLabel } from '../../agents/OpenRunLabel';
import { SeriesBar } from './SeriesBar';
import { isItemWaiting, useSeriesStore } from './series-store';
import { useKnownWork } from './use-known-work';

export function ListSeriesBar({ source }: { readonly source: AgentSourceKind | null }) {
  const { platform } = useAppContext();
  useKnownWork();
  const series = useSeriesStore((state) => state.series);
  const item = series?.items.find(({ key }) => key === series.current);
  if (series === null || item?.run.work !== null || item.run.source !== source) {
    return null;
  }
  const { run } = item;
  const { url } = run;
  return (
    <SeriesBar series={series} item={item} waiting={isItemWaiting(item)}>
      {url === null ? null : (
        <Button
          variant="primary"
          onClick={() => {
            platform.openExternal(url);
          }}
        >
          <OpenRunLabel run={run} />
        </Button>
      )}
    </SeriesBar>
  );
}
