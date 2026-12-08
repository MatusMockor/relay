import type { ExpandedOccurrence, StoredCalendarEvent } from '../../model/calendar';
import type { CalendarExpander } from '../../ports/calendar-adapters';
import { foldable, sameDetails } from './override-details';
import { isMaster, recurrenceInstant } from './series-cut';

type Series = readonly StoredCalendarEvent[];

export interface RedundancyCheck {
  isRedundant(
    override: StoredCalendarEvent,
    master: StoredCalendarEvent,
    series: Series,
    timeZone: string,
  ): boolean;
}

const SEARCH_MS = 2 * 86_400_000;

const sameSpan = (a: ExpandedOccurrence, b: ExpandedOccurrence): boolean =>
  Date.parse(a.start) === Date.parse(b.start) &&
  Date.parse(a.end) === Date.parse(b.end) &&
  a.allDay === b.allDay;

export class OverrideRedundancy implements RedundancyCheck {
  constructor(private readonly expander: Pick<CalendarExpander, 'expand'>) {}

  isRedundant(
    override: StoredCalendarEvent,
    master: StoredCalendarEvent,
    series: Series,
    timeZone: string,
  ): boolean {
    return (
      foldable(override, master) &&
      sameDetails(override, master) &&
      this.inPlace(override, master, series, timeZone)
    );
  }

  private inPlace(
    override: StoredCalendarEvent,
    master: StoredCalendarEvent,
    series: Series,
    timeZone: string,
  ): boolean {
    const others = series.filter((row) => !isMaster(row) && row.id !== override.id);
    const instant = recurrenceInstant(override.recurrenceId ?? '');
    const window = {
      from: new Date(Math.min(instant, Date.parse(override.startsAt)) - SEARCH_MS).toISOString(),
      to: new Date(Math.max(instant, Date.parse(override.endsAt)) + SEARCH_MS).toISOString(),
      timeZone,
    };
    const slot = this.expander
      .expand({ master, overrides: others }, window)
      .find((occurrence) => occurrence.recurrenceId === override.recurrenceId);
    const own = this.expander
      .expand({ master: null, overrides: [override] }, window)
      .find((occurrence) => occurrence.event.id === override.id);
    return slot !== undefined && own !== undefined && sameSpan(slot, own);
  }
}
