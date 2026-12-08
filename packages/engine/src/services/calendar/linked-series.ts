import type { StoredCalendarEvent } from '../../model/calendar';
import type { CalendarEventRepository } from '../../ports/calendar-event-repository';
import { seriesKey } from './calendar-source';
import { effectiveEvent, type SeriesMembership } from './effective-event';

type Series = readonly StoredCalendarEvent[];

export interface LinkedEvent {
  readonly shown: StoredCalendarEvent;
  readonly series: Series;
}

const seriesByKey = async (
  events: CalendarEventRepository,
  linked: readonly StoredCalendarEvent[],
): Promise<Map<string, Series>> => {
  const firstByKey = new Map(linked.map((event) => [seriesKey(event), event]));
  const loaded = await Promise.all(
    [...firstByKey].map(
      async ([key, event]) => [key, await events.findSeries(event.source, event.uid)] as const,
    ),
  );
  return new Map(loaded);
};

export const linkedSeries = async (
  events: CalendarEventRepository,
  membership: SeriesMembership,
  linked: readonly StoredCalendarEvent[],
): Promise<LinkedEvent[]> => {
  const series = await seriesByKey(events, linked);
  return linked.map((event) => {
    const members = series.get(seriesKey(event)) ?? [];
    return { shown: effectiveEvent(event, members, membership), series: members };
  });
};
