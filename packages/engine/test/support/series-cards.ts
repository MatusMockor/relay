import type { ThreadId } from '@relay/shared/domain';
import type { ParsedCalendar, ParsedCalendarEvent, StoredCalendarEvent } from '../../src';
import { calendarOf, ORGANIZER } from './calendar-fixtures';
import { ME } from './fixtures';
import { instance, rows } from './range-invites';
import { type TestEngine, USER_ID } from './test-engine';

export const ZONE = 'Europe/Bratislava';
export const SLOT = '2026-12-07T09:00:00.000Z';

export const oneMessage = (...calendars: ParsedCalendar[]): ParsedCalendar =>
  calendarOf('REQUEST', ...calendars.flatMap((calendar) => calendar.events));

export const inPlaceOverride = (overrides: Partial<ParsedCalendarEvent> = {}) =>
  instance('12-07', {
    sequence: 6,
    startsAt: SLOT,
    endsAt: '2026-12-07T10:00:00.000Z',
    rangeEndsAt: '2026-12-07T10:00:00.000Z',
    ...overrides,
  });

export const organizerPending = [
  { ...ORGANIZER, partstat: 'needs-action', role: 'CHAIR' },
  { name: ME.name, email: ME.email.toUpperCase(), partstat: 'needs-action', role: null },
] as const satisfies ParsedCalendarEvent['attendees'];

export const SHOUTED_ORGANIZER = { ...ORGANIZER, email: ORGANIZER.email.toUpperCase() };

export const masterRow = (engine: TestEngine) =>
  rows(engine).find((row) => row.recurrenceId === null);

export const slotRow = (engine: TestEngine) =>
  rows(engine).find((row) => row.recurrenceId === SLOT);

export const cardsOf = (engine: TestEngine, row: StoredCalendarEvent | undefined) =>
  engine.services.calendar.invitations(USER_ID, row?.threadId as ThreadId, ZONE);

export const cardIds = async (engine: TestEngine, row: StoredCalendarEvent | undefined) =>
  (await cardsOf(engine, row)).map((card) => card.eventId).sort();
