import { ProviderError } from '@relay/engine';
import { ImapIdentityRowSchema, ImapUidListSchema } from '@relay/shared/domain';
import type { ImapFlow, SearchObject } from 'imapflow';
import { requireAccepted } from './imap-results';
import { type SearchClient, sortedUids, uidSet } from './uid-batches';

const OUTSIDE = 'IMAP returned UIDs outside the requested set';

const requireWithin = (found: unknown, requested: ReadonlySet<number>): number[] => {
  const parsed = ImapUidListSchema.safeParse(found);
  if (!parsed.success || parsed.data.some((uid) => !requested.has(uid))) {
    throw new ProviderError(OUTSIDE);
  }
  return sortedUids(parsed.data);
};

export const searchAmong = async (
  client: SearchClient,
  uids: readonly number[],
  query: SearchObject = {},
): Promise<number[]> => {
  if (uids.length === 0) {
    return [];
  }
  const found = requireAccepted(
    'search',
    await client.search({ ...query, uid: uidSet(uids) }, { uid: true }),
  );
  return requireWithin(found, new Set(uids));
};

export const fetchAmong = async (
  client: Pick<ImapFlow, 'fetchAll'>,
  uids: readonly number[],
): Promise<number[]> => {
  if (uids.length === 0) {
    return [];
  }
  const rows = await client.fetchAll(uidSet(uids), { uid: true }, { uid: true });
  const found = rows.map((row) => ImapIdentityRowSchema.safeParse(row).data?.uid ?? 0);
  return requireWithin(found, new Set(uids));
};

export const presentAmong = async (
  client: SearchClient & Pick<ImapFlow, 'fetchAll'>,
  uids: readonly number[],
): Promise<number[]> =>
  sortedUids([...(await searchAmong(client, uids)), ...(await fetchAmong(client, uids))]);
