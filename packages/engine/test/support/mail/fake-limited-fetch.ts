import {
  fetchedUid,
  type LimitedFetch,
  type RemoteSelection,
  type SourceFetchLimit,
} from '../../../src';
import { failingItems } from './async-items';
import type { RemoteMessageRecord } from './fake-mail-server';
import { recordsOf, recordsSince } from './fake-message-streams';
import type { OpenedMailbox } from './fake-open-mailbox';
import { toRaw } from './fake-records';
import { summaryOf } from './fake-summaries';

export class FakeLimitControls {
  readonly selections: { path: string; selection: RemoteSelection }[] = [];
  readonly yielded: { path: string; uid: number; kind: LimitedFetch['kind'] }[] = [];
  readonly failUids = new Set<number>();
  failProbe = false;
  reject: Error | null = null;
  rejectAfter: { readonly items: number; readonly error: Error } | null = null;
  calendarFault: Error | 'missing' | null = null;
  onSelection: (() => void) | null = null;
  beforeCalendarRead: (() => void) | null = null;
}

const PROBE_FAILURE = 'Connection reset during the size probe';

const selectedRecords = (opened: OpenedMailbox, selection: RemoteSelection) =>
  selection.kind === 'since'
    ? recordsSince(opened.mailbox, selection.cursor)
    : recordsOf(
        opened.mailbox,
        [...selection.uids].sort((left, right) => left - right),
      );

const itemOf = (
  path: string,
  record: RemoteMessageRecord,
  limit: SourceFetchLimit,
  failUids: ReadonlySet<number>,
): LimitedFetch => {
  if (failUids.has(record.uid)) {
    const reason = `Fetching UID ${String(record.uid)} failed`;
    return { kind: 'failed', uid: record.uid, reason, scope: 'message' };
  }
  if (record.source.byteLength > limit.maxSourceBytes) {
    return { kind: 'summary', summary: summaryOf(record) };
  }
  return { kind: 'source', message: toRaw(path, record) };
};

const probeFailures = (selection: RemoteSelection, opened: OpenedMailbox): LimitedFetch[] => {
  const uids =
    selection.kind === 'uids'
      ? [...selection.uids].sort((left, right) => left - right)
      : selectedRecords(opened, selection).map((record) => record.uid);
  return uids.map((uid) => ({ kind: 'failed', uid, reason: PROBE_FAILURE, scope: 'batch' }));
};

async function* streamLimited(
  opened: OpenedMailbox,
  path: string,
  selection: RemoteSelection,
  limit: SourceFetchLimit,
): AsyncIterable<LimitedFetch> {
  const controls = opened.server.limits;
  const items = controls.failProbe
    ? probeFailures(selection, opened)
    : selectedRecords(opened, selection).map((record) =>
        itemOf(path, record, limit, controls.failUids),
      );
  const cut = controls.rejectAfter;
  for (const item of cut === null ? items : items.slice(0, cut.items)) {
    controls.yielded.push({ path, uid: fetchedUid(item), kind: item.kind });
    yield await Promise.resolve(item);
  }
  if (cut !== null) {
    controls.rejectAfter = null;
    await Promise.reject(cut.error);
  }
}

const validityOf = (selection: RemoteSelection): number | null =>
  selection.kind === 'uids' ? selection.uidValidity : (selection.cursor?.uidValidity ?? null);

export const fetchFakeWithinLimit = (
  open: (uidValidity: number | null) => OpenedMailbox | Error,
  path: string,
  selection: RemoteSelection,
  limit: SourceFetchLimit,
): AsyncIterable<LimitedFetch> => {
  const opened = open(validityOf(selection));
  if (opened instanceof Error) {
    return failingItems(opened);
  }
  const controls = opened.server.limits;
  controls.selections.push({ path, selection });
  controls.onSelection?.();
  if (controls.reject !== null) {
    return failingItems(controls.reject);
  }
  return streamLimited(opened, path, selection, limit);
};
