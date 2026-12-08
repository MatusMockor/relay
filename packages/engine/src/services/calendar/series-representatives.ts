import type { StoredCalendarEvent } from '../../model/calendar';
import { seriesKey } from './calendar-source';
import { isMaster } from './series-cut';

interface Shown {
  readonly shown: StoredCalendarEvent;
  readonly series: readonly StoredCalendarEvent[];
}

export type RedundantOverride = (
  override: StoredCalendarEvent,
  master: StoredCalendarEvent,
  series: readonly StoredCalendarEvent[],
) => boolean;

export const seriesRepresentatives = <Row extends Shown>(
  linked: readonly Row[],
  redundant: RedundantOverride,
): Row[] => {
  const masters = new Map(
    linked
      .filter((row) => isMaster(row.shown))
      .map((row) => [seriesKey(row.shown), row.shown] as const),
  );
  return linked.filter((row) => {
    const master = masters.get(seriesKey(row.shown));
    return master === undefined || !redundant(row.shown, master, row.series);
  });
};
