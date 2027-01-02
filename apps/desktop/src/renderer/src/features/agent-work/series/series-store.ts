import { type AgentRun, type AgentWorkRef, sameAgentWork } from '@relay/shared';
import { create } from 'zustand';
import type { Folder } from '../../../state/folders';
import { watchPresses } from '../press/press-clock';
import type { KnownWork } from './known-work';
import {
  addedTo,
  changeItem,
  closedItem,
  currentRunOf,
  finishedItems,
  firstAvailable,
  isStillWaiting,
  itemsOf,
  nextWaiting,
  observeItems,
  passGone,
  previousUnsolved,
  type SeriesItem,
  type SeriesItems,
  solvedItem,
  withAdded,
} from './series-model';
import { listOrigin, showRun } from './show-run';
import { isWorkWaiting } from './work-waiting';

export interface Series {
  readonly items: SeriesItems;
  readonly current: string;
  readonly origin: Folder;
  readonly finished: boolean;
}

interface SeriesStore {
  readonly series: Series | null;
  readonly known: KnownWork | null;
}

const NOTHING: SeriesStore = { series: null, known: null };

export const useSeriesStore = create<SeriesStore>(() => NOTHING);

export const resetSeries = (): void => {
  useSeriesStore.setState(NOTHING);
};

export const endSeries = (): void => {
  useSeriesStore.setState({ series: null });
};

const observed = (series: Series, known: KnownWork): Series => {
  const items = observeItems(series.items, known);
  return items === series.items ? series : { ...series, items };
};

export const observeWork = (known: KnownWork | null): void => {
  useSeriesStore.setState(({ series }) => ({
    known,
    series: known === null || series === null ? series : observed(series, known),
  }));
};

const changeSeries = (change: (series: Series) => Partial<Series>): void => {
  useSeriesStore.setState(({ series }) =>
    series === null ? {} : { series: { ...series, ...change(series) } },
  );
};

const show = ({ key, run }: SeriesItem): void => {
  const { series, known } = useSeriesStore.getState();
  if (series === null) {
    return;
  }
  changeSeries(() => ({ current: key }));
  showRun(currentRunOf(known, run), series.origin);
};

export const startSeries = (runs: readonly AgentRun[]): void => {
  const items = itemsOf(runs);
  const [first] = items;
  if (first === undefined) {
    return;
  }
  watchPresses();
  useSeriesStore.setState({
    series: { items, current: first.key, origin: listOrigin(), finished: false },
  });
  show(first);
};

export const itemOfWork = (work: AgentWorkRef): SeriesItem | null =>
  useSeriesStore
    .getState()
    .series?.items.find(({ run }) => run.work !== null && sameAgentWork(run.work, work)) ?? null;

export const enterItem = (key: string): void => {
  changeSeries(({ finished }) => (finished ? {} : { current: key }));
};

const changeOf = (key: string, change: (item: SeriesItem) => SeriesItem): void => {
  changeSeries(({ items }) => ({ items: changeItem(items, key, change) }));
};

export const solveItem = (key: string): void => {
  changeOf(key, solvedItem);
};

export const markItemDecided = (work: AgentWorkRef): void => {
  const item = itemOfWork(work);
  if (item !== null) {
    changeOf(item.key, (known) => ({ ...known, decided: true }));
  }
};

export const isItemWaiting = ({ run, outcome }: SeriesItem): boolean => {
  if (outcome === 'solved') {
    return false;
  }
  const { known } = useSeriesStore.getState();
  const inOverview = known === null || isStillWaiting(known, run);
  return run.work === null ? inOverview : (isWorkWaiting(run.work) ?? inOverview);
};

const leftItem = (item: SeriesItem): SeriesItem => {
  if (item.outcome === 'solved') {
    return item;
  }
  return isItemWaiting(item) ? { ...item, outcome: 'skipped' } : closedItem(item);
};

export const nextInSeries = (): void => {
  const { series, known } = useSeriesStore.getState();
  const item = series?.items.find(({ key }) => key === series.current);
  if (series === null || item === undefined || series.finished) {
    return;
  }
  const closed = changeItem(series.items, item.key, leftItem);
  const left = passGone(closed, item.key, known);
  const ahead = nextWaiting(left, item.key, known);
  const items =
    ahead === null && known !== null ? withAdded(left, addedTo(left, known.waiting)) : left;
  const next = ahead ?? firstAvailable(items, known);
  changeSeries(() => ({
    items: next === null ? finishedItems(items, item.key, known) : items,
    finished: next === null,
  }));
  if (next !== null) {
    show(next);
  }
};

export const previousInSeries = (): void => {
  const { series, known } = useSeriesStore.getState();
  const previous = series === null ? null : previousUnsolved(series.items, series.current, known);
  if (previous !== null && series?.finished === false) {
    show(previous);
  }
};
