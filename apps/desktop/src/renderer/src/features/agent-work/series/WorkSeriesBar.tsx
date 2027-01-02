import { sameAgentWork } from '@relay/shared';
import { useEffect } from 'react';
import { runKeyOf } from '../../agents/run-key';
import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';
import { useWork } from '../live/work-store';
import { useDecisions } from '../requests/decision-store';
import { useOpenedWork } from '../work-context';
import { othersWaiting, stepWaiting } from './next-waiting';
import { SeriesBar } from './SeriesBar';
import { enterItem, isItemWaiting, useSeriesStore } from './series-store';
import { nextText } from './series-words';
import { useKnownWork } from './use-known-work';

export function WorkSeriesBar() {
  const { work } = useOpenedWork();
  useWork(work);
  useDecisions(work);
  const waiting = useKnownWork()?.waiting ?? [];
  const series = useSeriesStore((state) => state.series);
  const item = series?.items.find(({ run }) => run.work !== null && sameAgentWork(run.work, work));
  const key = item?.key ?? null;
  useEffect(() => {
    if (key !== null) {
      enterItem(key);
    }
  }, [key]);
  if (series !== null && item !== undefined && series.current === item.key) {
    return <SeriesBar series={series} item={item} waiting={isItemWaiting(item)} />;
  }
  const others = othersWaiting(waiting, work);
  const [next] = others;
  return next === undefined ? null : (
    <div className="aw-series">
      <span className="sp" />
      <ActButton
        meaning={meaningOf('next', runKeyOf(next))}
        onClick={() => {
          stepWaiting(work, 1);
        }}
      >
        {nextText(others.length)}
      </ActButton>
    </div>
  );
}
