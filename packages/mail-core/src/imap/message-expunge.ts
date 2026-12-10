import type { ExpungeRequest, ExpungeResult } from '@relay/engine';
import { requireSameUidValidity } from './fetch-batch';
import type { ImapConnection } from './imap-connection';
import { parseExpungeRequest } from './expunge-request';
import { expungeOnClient } from './scoped-expunge';

const EXPUNGE = { operation: 'expunge', retryOnDisconnect: false } as const;

const NOTHING: ExpungeResult = { expunged: [], absent: [], mismatched: [], remaining: [] };

export const expungeMessages = async (
  connection: ImapConnection,
  path: string,
  request: ExpungeRequest,
): Promise<ExpungeResult> => {
  const { uidValidity, targets } = parseExpungeRequest(request);
  if (targets.length === 0) {
    return NOTHING;
  }
  const scope = { path, uidValidity: BigInt(uidValidity) };
  return connection.withMailbox(path, EXPUNGE, async (client, mailbox) => {
    requireSameUidValidity(path, scope.uidValidity, mailbox);
    return expungeOnClient(client, scope, targets);
  });
};
