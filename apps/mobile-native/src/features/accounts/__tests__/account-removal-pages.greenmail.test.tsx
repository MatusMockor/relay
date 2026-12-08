import { queryKeys } from '@relay/client/react';
import type { QueryClient } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react-native';
import {
  leaveAccounts,
  removeThroughPicker,
} from '../../../../test/support/account-removal-driver';
import { type Cleanups, SYNC_TIMEOUT } from '../../../../test/support/accounts-world';
import { findRowFor, queryRowFor, reachListEnd } from '../../../../test/support/inbox-driver';
import {
  ACCOUNTS_CHANNEL,
  cachedAccountIds,
  cachedThreadAccounts,
  inboxCursor,
  isFirstPage,
  isNextPage,
  LIST_CHANNEL,
} from '../../../../test/support/removal-race-driver';
import { renderApp } from '../../../../test/support/render-app';
import {
  A_SUBJECT,
  B_SUBJECT,
  runCleanups,
  startTwoAccounts,
  type TwoAccounts,
} from '../../../../test/support/two-accounts';

const DETAIL_CHANNEL = 'local.threads.get';

jest.setTimeout(90_000);

describe('a page in flight while an account is removed against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    await runCleanups(cleanups);
  });

  const holdNextPage = async (world: TwoAccounts) => {
    const queryClient = await renderApp(world.session.client, world.session.services);
    await findRowFor(A_SUBJECT, SYNC_TIMEOUT);
    expect(screen.getAllByTestId('thread-row')).toHaveLength(1);
    const cursor = inboxCursor(queryClient);
    expect(cursor).toEqual(expect.any(String));
    const held = world.session.tap.holdReply(LIST_CHANNEL, isNextPage);
    await act(() => {
      reachListEnd();
    });
    await held.reached;
    return { queryClient, held, cursor };
  };

  const pageArrived = async (queryClient: QueryClient, cursor: string | null | undefined) => {
    await waitFor(() => {
      expect(inboxCursor(queryClient)).not.toBe(cursor);
    });
  };

  it('drops a page that was in flight during removal', async () => {
    const world = await startTwoAccounts(cleanups, { pageLimit: 1 });
    expect(world.second).not.toBeNull();
    const secondId = world.second?.id;
    const { tap } = world.session;
    const { queryClient, held, cursor } = await holdNextPage(world);
    tap.refuse(ACCOUNTS_CHANNEL);
    tap.refuse(LIST_CHANNEL, Number.POSITIVE_INFINITY, isFirstPage);

    await removeThroughPicker(world.secondMailbox.email);
    await leaveAccounts();
    held.release();
    await pageArrived(queryClient, cursor);

    expect(queryRowFor(B_SUBJECT)).toBeNull();
    expect(queryRowFor(A_SUBJECT)).not.toBeNull();
    expect(cachedThreadAccounts(queryClient)).not.toContain(secondId);
    await act(() => queryClient.refetchQueries({ queryKey: queryKeys.threadLists() }));
    expect(queryRowFor(B_SUBJECT)).toBeNull();
    expect(cachedThreadAccounts(queryClient)).not.toContain(secondId);
  });

  it('keeps a late page of a removed account out after the accounts refetch succeeded', async () => {
    const world = await startTwoAccounts(cleanups, { pageLimit: 1 });
    expect(world.second).not.toBeNull();
    const secondId = world.second?.id;
    const { tap } = world.session;
    const { queryClient, held, cursor } = await holdNextPage(world);
    tap.refuse(LIST_CHANNEL, Number.POSITIVE_INFINITY, isFirstPage);
    const accountLists = tap.calls(ACCOUNTS_CHANNEL).length;

    await removeThroughPicker(world.secondMailbox.email);
    await waitFor(() => {
      expect(cachedAccountIds(queryClient)).toEqual([world.first.id]);
    });
    await leaveAccounts();
    held.release();
    await pageArrived(queryClient, cursor);
    await act(() => queryClient.refetchQueries({ queryKey: queryKeys.threadLists() }));

    expect(queryRowFor(B_SUBJECT)).toBeNull();
    expect(queryRowFor(A_SUBJECT)).not.toBeNull();
    expect(cachedThreadAccounts(queryClient)).not.toContain(secondId);
    expect(tap.calls(ACCOUNTS_CHANNEL).length).toBeGreaterThan(accountLists);
  });

  it('keeps a thread read that was in flight during removal out of the cache', async () => {
    const world = await startTwoAccounts(cleanups);
    expect(world.second).not.toBeNull();
    const { core, client, tap } = world.session;
    const [thread] = (await core.listThreads({ view: 'inbox', accountId: world.second?.id })).items;
    expect(thread).toBeDefined();
    if (thread === undefined) {
      return;
    }
    const queryClient = await renderApp(client, world.session.services);
    await findRowFor(A_SUBJECT, SYNC_TIMEOUT);
    const held = tap.holdReply(DETAIL_CHANNEL);
    const read = queryClient.prefetchQuery({
      queryKey: queryKeys.thread(thread.id),
      queryFn: () => client.getThread(thread.id),
    });
    await held.reached;

    await removeThroughPicker(world.secondMailbox.email);
    await leaveAccounts();
    held.release();
    await act(() => read);

    expect(queryClient.getQueryData(queryKeys.thread(thread.id))).toBeUndefined();
    expect(queryRowFor(B_SUBJECT)).toBeNull();
    expect([...world.session.removals.pending()]).toEqual([]);
  });
});
