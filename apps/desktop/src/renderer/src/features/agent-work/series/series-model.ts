import { type AgentRun, sameAgentWork } from '@relay/shared';
import { runKeyOf } from '../../agents/run-key';
import type { KnownWork } from './known-work';

export type SeriesOutcome = 'waiting' | 'solved' | 'skipped' | 'gone';

export interface SeriesItem {
  readonly key: string;
  readonly run: AgentRun;
  readonly outcome: SeriesOutcome;
  readonly decided: boolean;
  readonly solved: number;
  readonly left: boolean;
}

export type SeriesItems = readonly SeriesItem[];

export interface SeriesSummary {
  readonly solved: number;
  readonly skipped: number;
  readonly gone: number;
}

export const isSameRun = (left: AgentRun, right: AgentRun): boolean =>
  runKeyOf(left) === runKeyOf(right) ||
  (left.work !== null && right.work !== null && sameAgentWork(left.work, right.work));

const itemOf = (run: AgentRun): SeriesItem => ({
  key: runKeyOf(run),
  run,
  outcome: 'waiting',
  decided: false,
  solved: 0,
  left: false,
});

export const itemsOf = (runs: readonly AgentRun[]): SeriesItems =>
  runs
    .filter((run, index) => runs.findIndex((other) => isSameRun(other, run)) === index)
    .map(itemOf);

export const currentRunOf = (known: KnownWork | null, run: AgentRun): AgentRun =>
  known?.overview.flatMap(({ runs }) => runs).find((other) => isSameRun(other, run)) ?? run;

export const isStillWaiting = ({ overview, sources }: KnownWork, run: AgentRun): boolean => {
  if (!sources.includes(run.source)) {
    return false;
  }
  const snapshot = overview.find(({ source }) => source === run.source);
  const current = snapshot?.runs.find((other) => isSameRun(other, run));
  if (snapshot === undefined || snapshot.status !== 'ok') {
    return true;
  }
  return current === undefined ? snapshot.limited : current.state === 'needsMe';
};

export const isPutOff = ({ overview, waiting }: KnownWork, run: AgentRun): boolean => {
  const current = overview.flatMap(({ runs }) => runs).find((other) => isSameRun(other, run));
  return current?.state === 'needsMe' && !waiting.some((other) => isSameRun(other, run));
};

export const changeItem = (
  items: SeriesItems,
  key: string,
  change: (item: SeriesItem) => SeriesItem,
): SeriesItems => items.map((item) => (item.key === key ? change(item) : item));

export const solvedItem = (item: SeriesItem): SeriesItem =>
  item.outcome === 'solved' ? item : { ...item, outcome: 'solved', solved: item.solved + 1 };

export const closedItem = (item: SeriesItem): SeriesItem =>
  item.decided ? solvedItem(item) : { ...item, outcome: 'gone' };

const passedItem = (item: SeriesItem, known: KnownWork): SeriesItem => {
  if (!isStillWaiting(known, item.run)) {
    return closedItem(item);
  }
  return isPutOff(known, item.run) ? { ...item, outcome: 'skipped' } : item;
};

export const passUnavailable = (
  items: SeriesItems,
  current: string,
  known: KnownWork | null,
): SeriesItems =>
  known === null
    ? items
    : items.map((item) =>
        item.key === current || item.outcome !== 'waiting' ? item : passedItem(item, known),
      );

const leftBehind = (item: SeriesItem): SeriesItem => ({
  ...(item.decided && item.outcome === 'skipped' ? solvedItem(item) : item),
  left: true,
});

export const observeItems = (items: SeriesItems, known: KnownWork): SeriesItems => {
  const hasLeft = ({ left, run }: SeriesItem) => !left && !isStillWaiting(known, run);
  return items.some(hasLeft)
    ? items.map((item) => (hasLeft(item) ? leftBehind(item) : item))
    : items;
};

export const addedTo = (items: SeriesItems, waiting: readonly AgentRun[]): readonly AgentRun[] =>
  waiting.filter((run) =>
    items
      .filter((item) => isSameRun(item.run, run))
      .every(({ left, outcome }) => left && outcome !== 'waiting'),
  );

export const withAdded = (items: SeriesItems, added: readonly AgentRun[]): SeriesItems => {
  const solvedBefore = (run: AgentRun) =>
    items.find((item) => isSameRun(item.run, run))?.solved ?? 0;
  const taken = itemsOf(added).map((item) => ({ ...item, solved: solvedBefore(item.run) }));
  return [...items.filter(({ run }) => !added.some((other) => isSameRun(other, run))), ...taken];
};

export const nextWaiting = (items: SeriesItems, key: string): SeriesItem | null => {
  const index = items.findIndex((item) => item.key === key);
  const ahead = [...items.slice(index + 1), ...items.slice(0, Math.max(0, index))];
  return ahead.find(({ outcome }) => outcome === 'waiting') ?? null;
};

export const previousUnsolved = (
  items: SeriesItems,
  key: string,
  known: KnownWork | null,
): SeriesItem | null =>
  items
    .slice(
      0,
      Math.max(
        0,
        items.findIndex((item) => item.key === key),
      ),
    )
    .filter(({ run }) => known === null || !isPutOff(known, run))
    .findLast(({ outcome }) => outcome === 'waiting' || outcome === 'skipped') ?? null;

const countOf = (items: SeriesItems, wanted: SeriesOutcome): number =>
  items.filter(({ outcome }) => outcome === wanted).length;

export const summaryOf = (items: SeriesItems): SeriesSummary => ({
  solved: items.reduce((sum, { solved }) => sum + solved, 0),
  skipped: countOf(items, 'skipped'),
  gone: countOf(items, 'gone'),
});
