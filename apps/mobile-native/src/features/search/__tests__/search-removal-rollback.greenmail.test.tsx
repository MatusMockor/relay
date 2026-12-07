import { queryKeys } from '@relay/client/react';
import type { AccountId, ThreadPage } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { z } from 'zod';
import {
  leaveAccounts,
  removeThroughPicker,
} from '../../../../test/support/account-removal-driver';
import { type Cleanups, SYNC_TIMEOUT } from '../../../../test/support/accounts-world';
import { findRowFor, queryRowFor } from '../../../../test/support/inbox-driver';
import {
  LIST_CHANNEL,
  SEARCH_CHANNEL,
  SEARCH_TIMEOUT,
} from '../../../../test/support/removal-race-driver';
import { renderApp } from '../../../../test/support/render-app';
import { openSearchTab, typeSearch } from '../../../../test/support/search-driver';
import { SERVER_FAILED, serverRowLabels } from '../../../../test/support/server-search-driver';
import {
  A_SUBJECT,
  B_SUBJECT,
  runCleanups,
  SEARCH_TEXT,
  startTwoAccounts,
} from '../../../../test/support/two-accounts';

const ACTION_CHANNEL = 'local.threads.action';
const DETAIL_CHANNEL = 'local.threads.get';

const DoneInputSchema = z.object({ action: z.object({ type: z.literal('done') }) });
const SearchKeySchema = z.tuple([
  z.unknown(),
  z.unknown(),
  z.unknown(),
  z.object({ q: z.string() }),
]);

const isDone = (input: unknown): boolean => DoneInputSchema.safeParse(input).success;

const cachedSearchAccounts = (queryClient: QueryClient): AccountId[] =>
  queryClient
    .getQueriesData<ThreadPage>({ queryKey: queryKeys.threadLists() })
    .filter(([key]) => SearchKeySchema.safeParse(key).success)
    .flatMap(([, page]) => page?.items ?? [])
    .map(({ accountId }) => accountId);

jest.setTimeout(90_000);

describe('search after a removed account comes back into the cache against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    await runCleanups(cleanups);
  });

  it('keeps the rolled back search row of the removed account hidden', async () => {
    const world = await startTwoAccounts(cleanups);
    const { second, session } = world;
    expect(second).not.toBeNull();
    if (second === null) {
      return;
    }
    const queryClient = await renderApp(session.client, session.services);
    await findRowFor(B_SUBJECT, SYNC_TIMEOUT);
    await openSearchTab();
    await typeSearch(SEARCH_TEXT);
    await fireEvent.press(await findRowFor(B_SUBJECT));
    await screen.findByRole('header', { name: B_SUBJECT });
    const held = session.tap.holdRequest(ACTION_CHANNEL, isDone);
    await fireEvent.press(await screen.findByRole('button', { name: 'Hotovo' }));
    await held.reached;
    await findRowFor(A_SUBJECT);
    session.tap.refuse(LIST_CHANNEL);
    session.tap.refuse(DETAIL_CHANNEL);
    session.tap.refuse(SEARCH_CHANNEL);
    await removeThroughPicker(world.secondMailbox.email);
    await leaveAccounts();

    held.release();

    await waitFor(() => {
      expect(cachedSearchAccounts(queryClient)).toContain(second.id);
    }, SYNC_TIMEOUT);
    expect(await screen.findByText(SERVER_FAILED, {}, SEARCH_TIMEOUT)).toBeTruthy();
    const searches = session.tap.calls(SEARCH_CHANNEL).length;
    await fireEvent.press(screen.getByRole('button', { name: 'Skúsiť znova' }));
    await waitFor(() => {
      expect(session.tap.calls(SEARCH_CHANNEL).length).toBeGreaterThan(searches);
      expect(screen.queryByText(SERVER_FAILED)).not.toBeNull();
    }, SEARCH_TIMEOUT);

    expect(queryRowFor(B_SUBJECT)).toBeNull();
    expect(serverRowLabels().filter((label) => label.includes(B_SUBJECT))).toEqual([]);
    expect(queryRowFor(A_SUBJECT)).not.toBeNull();
  });
});
