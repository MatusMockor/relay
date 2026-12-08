import type { MailClient } from '@relay/client';
import { queryKeys } from '@relay/client/react';
import type { AccountId, MailAccount } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';

const cachedAccounts = (queryClient: QueryClient): readonly MailAccount[] =>
  queryClient.getQueryData<readonly MailAccount[]>(queryKeys.accounts()) ?? [];

export const accountsLeft = async (
  client: MailClient,
  queryClient: QueryClient,
  removed: ReadonlySet<AccountId>,
): Promise<boolean> => {
  const fresh = await client.listAccounts().catch(() => null);
  return (fresh ?? cachedAccounts(queryClient)).some(({ id }) => !removed.has(id));
};
