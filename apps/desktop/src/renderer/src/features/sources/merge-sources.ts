import { compareThreadPositions, sortsAfter, type ThreadPosition } from '@relay/client';
import { positionOf } from '../mail/item-position';
import type { ListItem } from '../mail/list-items';

export type SourceId = 'mail' | 'chat';

export type SourceStatus = 'loading' | 'ready' | 'failed';

export interface ListSource {
  readonly id: SourceId;
  readonly items: readonly ListItem[];
  readonly status: SourceStatus;
  readonly hasMore: boolean;
  readonly pageFailed: boolean;
}

export interface MergedSources {
  readonly items: readonly ListItem[];
  readonly loading: boolean;
  readonly edge: SourceId | null;
  readonly starved: SourceId | null;
  readonly failed: readonly SourceId[];
}

interface Placed {
  readonly item: ListItem;
  readonly position: ThreadPosition;
}

interface Boundary {
  readonly id: SourceId;
  readonly position: ThreadPosition;
}

const placedOf = (source: ListSource): Placed[] =>
  source.items.flatMap((item) => {
    const position = positionOf(item);
    return position === null ? [] : [{ item, position }];
  });

const isStarved = (source: ListSource): boolean =>
  source.status === 'ready' && source.hasMore && placedOf(source).length === 0;

const isFailed = (source: ListSource): boolean =>
  source.status === 'failed' || (isStarved(source) && source.pageFailed);

const boundaryOf = (source: ListSource): Boundary[] => {
  if (!source.hasMore) {
    return [];
  }
  const last = placedOf(source)
    .map(({ position }) => position)
    .sort(compareThreadPositions)
    .at(-1);
  return last === undefined ? [] : [{ id: source.id, position: last }];
};

export const mergeSources = (sources: readonly ListSource[]): MergedSources => {
  const failed = sources.filter(isFailed).map((source) => source.id);
  const alive = sources.filter((source) => !isFailed(source));
  const starved = alive.find(isStarved)?.id ?? null;
  if (starved !== null || alive.some((source) => source.status === 'loading')) {
    return { items: [], loading: true, edge: null, starved, failed };
  }
  const edge =
    alive
      .flatMap(boundaryOf)
      .sort((left, right) => compareThreadPositions(left.position, right.position))
      .at(0) ?? null;
  const items = alive
    .flatMap(placedOf)
    .filter(({ position }) => edge === null || !sortsAfter(position, edge.position))
    .sort((left, right) => compareThreadPositions(left.position, right.position))
    .map(({ item }) => item);
  return { items, loading: false, edge: edge?.id ?? null, starved: null, failed };
};
