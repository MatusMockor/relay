import type { ReactNode } from 'react';
import { Button } from '@relay/ui';
import { selectFolder } from '../../mail/navigation';
import { ActButton } from '../ActButton';
import { addedTo, nextWaiting, type SeriesItem, summaryOf } from './series-model';
import { endSeries, nextInSeries, type Series, useSeriesStore } from './series-store';
import { addedText, placeText, summaryText } from './series-words';

const LABEL = 'Vybavovanie čakajúcich';

function SeriesSummaryBar({ series }: { readonly series: Series }) {
  return (
    <div className="aw-series" role="group" aria-label={LABEL}>
      <b role="status">{summaryText(summaryOf(series.items))}</b>
      <span className="sp" />
      <Button
        onClick={() => {
          endSeries();
          selectFolder(series.origin);
        }}
      >
        Späť na zoznam
      </Button>
    </div>
  );
}

const leaveLabel = (waiting: boolean, last: boolean): string => {
  if (waiting) {
    return 'Preskočiť';
  }
  return last ? 'Dokončiť' : 'Ďalšia';
};

export interface SeriesBarProps {
  readonly series: Series;
  readonly item: SeriesItem;
  readonly waiting: boolean;
  readonly children?: ReactNode;
}

export function SeriesBar({ series, item, waiting, children }: SeriesBarProps) {
  const runs = useSeriesStore(({ known }) => known?.waiting);
  if (series.finished) {
    return <SeriesSummaryBar series={series} />;
  }
  const added = addedTo(series.items, runs ?? []).length;
  const last = added === 0 && nextWaiting(series.items, item.key) === null;
  return (
    <div className="aw-series" role="group" aria-label={LABEL}>
      <b>{placeText(series)}</b>
      <span className="aw-series-n" role="status">
        {added === 0 ? null : addedText(added)}
      </span>
      <span className="sp" />
      {children}
      <ActButton onClick={nextInSeries}>{leaveLabel(waiting, last)}</ActButton>
      <Button variant="ghost" onClick={endSeries}>
        Ukončiť
      </Button>
    </div>
  );
}
