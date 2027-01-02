import type { ReactNode } from 'react';
import { selectFolder } from '../../mail/navigation';
import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';
import { addedTo, nextWaiting, passUnavailable, type SeriesItem, summaryOf } from './series-model';
import { endSeries, nextInSeries, type Series, useSeriesStore } from './series-store';
import { addedText, placeText, summaryText } from './series-words';

const LABEL = 'Vybavovanie čakajúcich';

function SeriesSummaryBar({ series }: { readonly series: Series }) {
  return (
    <div className="aw-series" role="group" aria-label={LABEL}>
      <b role="status">{summaryText(summaryOf(series.items))}</b>
      <span className="sp" />
      <ActButton
        meaning="leave"
        onClick={() => {
          endSeries();
          selectFolder(series.origin);
        }}
      >
        Späť na zoznam
      </ActButton>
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
  const known = useSeriesStore((state) => state.known);
  if (series.finished) {
    return <SeriesSummaryBar series={series} />;
  }
  const added = addedTo(series.items, known?.waiting ?? []).length;
  const ahead = nextWaiting(passUnavailable(series.items, item.key, known), item.key);
  const last = added === 0 && ahead === null;
  const label = leaveLabel(waiting, last);
  return (
    <div className="aw-series" role="group" aria-label={LABEL}>
      <b>{placeText(series)}</b>
      <span className="aw-series-n" role="status">
        {added === 0 ? null : addedText(added)}
      </span>
      <span className="sp" />
      {children}
      <ActButton meaning={meaningOf(label, item.key)} onClick={nextInSeries}>
        {label}
      </ActButton>
      <ActButton meaning="end" variant="ghost" onClick={endSeries}>
        Ukončiť
      </ActButton>
    </div>
  );
}
