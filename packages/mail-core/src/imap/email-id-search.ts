import { ProviderError, ValidationError } from '@relay/engine';
import { GmailMessageIdSchema, ImapUidSchema } from '@relay/shared/domain';
import type { ImapFlow, SearchObject } from 'imapflow';
import { z } from 'zod';
import type { ImapConnection } from './imap-connection';
import { requireAccepted } from './imap-results';
import { chunk, sortedUids, uidSet } from './uid-batches';

type EmailIdClient = Pick<ImapFlow, 'capabilities' | 'noop' | 'search' | 'fetchAll'>;

const SEARCH = { operation: 'search', retryOnDisconnect: true } as const;
const IDS_PER_SEARCH = 50;

const EmailIdListSchema = z.array(GmailMessageIdSchema);
const UidListSchema = z.array(ImapUidSchema);
const EmailIdRowSchema = z.object({ uid: ImapUidSchema, emailId: z.string().optional() });

const parseEmailIds = (emailIds: readonly string[]): string[] => {
  const parsed = EmailIdListSchema.safeParse(emailIds);
  if (!parsed.success) {
    throw new ValidationError(`Invalid Gmail message ids: ${parsed.error.message}`);
  }
  return [...new Set(parsed.data)];
};

const queryOf = (emailIds: readonly string[]): SearchObject => {
  const [only] = emailIds;
  if (emailIds.length === 1 && only !== undefined) {
    return { emailId: only };
  }
  return { or: emailIds.map((emailId) => ({ emailId })) };
};

const searchHits = async (client: EmailIdClient, emailIds: readonly string[]) => {
  const found = requireAccepted('search', await client.search(queryOf(emailIds), { uid: true }));
  const parsed = UidListSchema.safeParse(found);
  if (!parsed.success) {
    throw new ProviderError('IMAP search returned invalid UIDs');
  }
  return parsed.data;
};

const confirmedEmailIds = async (client: EmailIdClient, uids: readonly number[]) => {
  if (uids.length === 0) {
    return new Set<string>();
  }
  const rows = await client.fetchAll(uidSet(uids), { uid: true }, { uid: true });
  const requested = new Set(uids);
  const confirmed = new Map<number, string>();
  for (const row of rows) {
    const parsed = EmailIdRowSchema.safeParse(row);
    if (!parsed.success || !requested.has(parsed.data.uid)) {
      throw new ProviderError('IMAP fetch returned an invalid email id row');
    }
    confirmed.set(parsed.data.uid, parsed.data.emailId ?? '');
  }
  if (confirmed.size !== requested.size) {
    throw new ProviderError('IMAP fetch did not confirm every searched message');
  }
  return new Set(confirmed.values());
};

const searchOnClient = async (client: EmailIdClient, emailIds: readonly string[]) => {
  if (!client.capabilities.has('X-GM-EXT-1') || client.capabilities.has('OBJECTID')) {
    throw new ProviderError('IMAP server cannot search by Gmail message id');
  }
  await client.noop();
  const hits: number[] = [];
  for (const batch of chunk(emailIds, IDS_PER_SEARCH)) {
    hits.push(...(await searchHits(client, batch)));
  }
  const confirmed = await confirmedEmailIds(client, sortedUids(hits));
  return emailIds.filter((emailId) => confirmed.has(emailId));
};

export const searchEmailIds = async (
  connection: ImapConnection,
  path: string,
  emailIds: readonly string[],
): Promise<string[]> => {
  const unique = parseEmailIds(emailIds);
  if (unique.length === 0) {
    return [];
  }
  return connection.withMailbox(path, SEARCH, (client) => searchOnClient(client, unique));
};
