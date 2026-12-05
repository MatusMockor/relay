import type { EffectGates } from '../../model/placement-ingest';
import type { RemoteMessageSummary } from '../../model/remote-mail';
import { errorMessage } from '../shared/mail-provider-sessions';
import type { IngestTarget } from './ingest-target';
import { effectClaims, FULL_EFFECTS } from './placement-effects';

export type CalendarRead = (uid: number) => Promise<string[] | null>;

export interface SummaryEffects {
  readonly gates: EffectGates;
  readonly calendarParts: readonly string[];
  readonly calendarDeferred: boolean;
  readonly deferredReason: string | null;
}

const CALENDAR_TYPES: ReadonlySet<string> = new Set([
  'text/calendar',
  'application/ics',
  'application/x-ics',
]);

export const listsCalendarPart = (summary: RemoteMessageSummary): boolean =>
  summary.attachments.some(
    (attachment) =>
      CALENDAR_TYPES.has(attachment.contentType.toLowerCase()) ||
      /\.ics$/i.test(attachment.filename ?? ''),
  );

export type CalendarReadResult = { readonly parts: string[] | null } | { readonly failure: string };

export const readCalendarParts = (
  calendar: CalendarRead,
  uid: number,
): Promise<CalendarReadResult> =>
  calendar(uid).then(
    (parts) => ({ parts }),
    (error: unknown) => ({ failure: errorMessage(error) }),
  );

export const summaryEffects = async (
  target: IngestTarget,
  summary: RemoteMessageSummary,
  calendar: CalendarRead,
): Promise<SummaryEffects> => {
  const claims = effectClaims(target, FULL_EFFECTS);
  const base: SummaryEffects = {
    gates: { jira: claims.jira, invite: false },
    calendarParts: [],
    calendarDeferred: false,
    deferredReason: null,
  };
  if (!claims.invite || !listsCalendarPart(summary)) {
    return base;
  }
  const read = await readCalendarParts(calendar, summary.uid);
  if ('failure' in read) {
    return { ...base, calendarDeferred: true, deferredReason: read.failure };
  }
  if (read.parts === null || read.parts.length === 0) {
    return base;
  }
  return { ...base, gates: { jira: claims.jira, invite: true }, calendarParts: read.parts };
};
