import type {
  CalendarSeries,
  CalendarWindow,
  ExpandedOccurrence,
  StoredCalendarEvent,
} from '../../../src';

const WEEK_MS = 7 * 86_400_000;

const occurrenceOf = (row: StoredCalendarEvent): ExpandedOccurrence => ({
  event: row,
  recurrenceId: row.recurrenceId,
  start: row.startsAt,
  end: row.endsAt,
  allDay: row.allDay,
});

const slotsUntil = (master: StoredCalendarEvent, to: number): number[] => {
  const last = master.rangeEndsAt === null ? to : Math.min(to, Date.parse(master.rangeEndsAt));
  const slots: number[] = [];
  for (let at = Date.parse(master.startsAt); at < last; at += WEEK_MS) {
    slots.push(at);
  }
  return slots;
};

const weekly = (
  master: StoredCalendarEvent,
  overrides: readonly StoredCalendarEvent[],
  window: CalendarWindow,
): ExpandedOccurrence[] => {
  const duration = Date.parse(master.endsAt) - Date.parse(master.startsAt);
  const taken = new Set(overrides.map((override) => override.recurrenceId));
  return slotsUntil(master, Date.parse(window.to))
    .map((at) => new Date(at).toISOString())
    .filter((slot) => !taken.has(slot))
    .map((slot) => ({
      ...occurrenceOf(master),
      recurrenceId: slot,
      start: slot,
      end: new Date(Date.parse(slot) + duration).toISOString(),
    }));
};

const masterOccurrences = (
  series: CalendarSeries,
  window: CalendarWindow,
): ExpandedOccurrence[] => {
  const { master } = series;
  if (master === null) {
    return [];
  }
  if (!master.recurring) {
    return [occurrenceOf(master)];
  }
  return weekly(master, series.overrides, window);
};

export const storedOccurrences = (
  series: CalendarSeries,
  window: CalendarWindow,
): ExpandedOccurrence[] =>
  [...masterOccurrences(series, window), ...series.overrides.map(occurrenceOf)].filter(
    (occurrence) =>
      Date.parse(occurrence.start) < Date.parse(window.to) &&
      Date.parse(occurrence.end) > Date.parse(window.from),
  );
