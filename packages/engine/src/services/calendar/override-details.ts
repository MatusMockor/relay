import type { StoredCalendarEvent } from '../../model/calendar';
import { isRangeRecord } from './recurrence-slot';
import { isMaster } from './series-cut';

const lower = (email: string | undefined): string | null => email?.toLowerCase() ?? null;

const attendeeEmails = (event: StoredCalendarEvent): string =>
  [...new Set(event.attendees.map((attendee) => attendee.email.toLowerCase()))].sort().join('\n');

export const foldable = (override: StoredCalendarEvent, master: StoredCalendarEvent): boolean =>
  master.recurring &&
  master.status !== 'cancelled' &&
  !isMaster(override) &&
  !isRangeRecord(override) &&
  override.status !== 'cancelled';

export const sameDetails = (override: StoredCalendarEvent, master: StoredCalendarEvent): boolean =>
  override.summary === master.summary &&
  override.location === master.location &&
  override.description === master.description &&
  override.method === master.method &&
  override.status === master.status &&
  override.myPartstat === master.myPartstat &&
  lower(override.organizer?.email) === lower(master.organizer?.email) &&
  override.organizer?.name === master.organizer?.name &&
  attendeeEmails(override) === attendeeEmails(master);
