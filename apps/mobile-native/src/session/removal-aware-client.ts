import type { MailClient } from '@relay/client';
import type { AccountId } from '@relay/shared';
import type { RemovalLog } from '../features/accounts/removal-log';

const settled = async <Answer>(
  log: RemovalLog,
  call: () => Promise<Answer>,
  without: (answer: Answer, removed: ReadonlySet<AccountId>) => Answer,
): Promise<Answer> => {
  const ticket = log.begin();
  try {
    const answer = await call();
    return without(answer, ticket.removedSince());
  } finally {
    ticket.settle();
  }
};

export const removalAwareClient = (inner: MailClient, log: RemovalLog): MailClient => ({
  ...inner,
  listThreads: (params) =>
    settled(
      log,
      () => inner.listThreads(params),
      (page, removed) => ({
        ...page,
        items: page.items.filter(({ accountId }) => !removed.has(accountId)),
      }),
    ),
  searchServer: (request) =>
    settled(
      log,
      () => inner.searchServer(request),
      (response, removed) => ({
        ...response,
        hits: response.hits.filter(({ thread }) => !removed.has(thread.accountId)),
      }),
    ),
});
