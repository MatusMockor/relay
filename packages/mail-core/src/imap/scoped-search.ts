import { ProviderError } from '@relay/engine';
import { ImapUidSchema } from '@relay/shared/domain';
import type { SearchObject } from 'imapflow';
import { z } from 'zod';
import { requireAccepted } from './imap-results';
import { type SearchClient, sortedUids, uidSet } from './uid-batches';

const UidListSchema = z.array(ImapUidSchema);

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
  const requested = new Set(uids);
  const parsed = UidListSchema.safeParse(found);
  if (!parsed.success || parsed.data.some((uid) => !requested.has(uid))) {
    throw new ProviderError('IMAP search returned UIDs outside the requested set');
  }
  return sortedUids(parsed.data);
};
