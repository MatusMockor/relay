import { type MailClient, MailClientError } from '@relay/client';
import type { AccountId, ThreadDetail } from '@relay/shared';
import type { RemovalLog } from '../features/accounts/removal-log';
import { THREAD_REMOVED } from '../features/accounts/removal-texts';

const settled = async <Answer>(
  log: RemovalLog,
  call: () => Promise<Answer>,
  without: (answer: Answer, removed: ReadonlySet<AccountId>) => Answer | Promise<Answer>,
): Promise<Answer> => {
  const ticket = log.begin();
  try {
    const answer = await call();
    return await without(answer, ticket.removedSince());
  } finally {
    ticket.settle();
  }
};

const withoutRemovedThread = (
  detail: ThreadDetail,
  removed: ReadonlySet<AccountId>,
): Promise<ThreadDetail> => {
  if (!removed.has(detail.thread.accountId)) {
    return Promise.resolve(detail);
  }
  return Promise.reject(new MailClientError({ code: 'not_found', message: THREAD_REMOVED }));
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
  getThread: (threadId) => settled(log, () => inner.getThread(threadId), withoutRemovedThread),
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
