import { ALL_ACCOUNTS_LABEL as ALL } from '@relay/client/mobile';
import type { QueryClient } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  leaveAccounts,
  removeThroughPicker,
  scopeControl,
} from '../../../../test/support/account-removal-driver';
import { type Cleanups, SYNC_TIMEOUT } from '../../../../test/support/accounts-world';
import { chooseAccount, findRowFor, queryRowFor } from '../../../../test/support/inbox-driver';
import {
  ACCOUNTS_CHANNEL,
  cachedAccountIds,
  LIST_CHANNEL,
  SEARCH_CHANNEL,
  SEARCH_TIMEOUT,
  unscopedSearchesAfter,
  waitForNewServerAnswer,
} from '../../../../test/support/removal-race-driver';
import { renderApp } from '../../../../test/support/render-app';
import { openSearchTab, typeSearch } from '../../../../test/support/search-driver';
import {
  localRowLabels,
  SERVER_PENDING,
  serverRowLabels,
} from '../../../../test/support/server-search-driver';
import { openTasksTab, taskRowLabels } from '../../../../test/support/tasks-driver';
import {
  A_OLD_SUBJECT,
  A_SUBJECT,
  B_NAME,
  B_OLD_SUBJECT,
  B_SUBJECT,
  runCleanups,
  SEARCH_TEXT,
  startTwoAccounts,
  type TwoAccounts,
} from '../../../../test/support/two-accounts';

jest.setTimeout(120_000);

describe('removing an account during a search against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    await runCleanups(cleanups);
  });

  const searchBoth = async (world: TwoAccounts): Promise<QueryClient> => {
    const queryClient = await renderApp(world.session.client, world.session.services);
    await findRowFor(A_SUBJECT, SYNC_TIMEOUT);
    await openSearchTab();
    await typeSearch(SEARCH_TEXT);
    await findRowFor(A_SUBJECT);
    await findRowFor(B_SUBJECT);
    return queryClient;
  };

  const showsServerRow = (subject: string): boolean =>
    serverRowLabels().some((label) => label.includes(subject));

  it('removes the selected account during a search', async () => {
    const world = await startTwoAccounts(cleanups, { oldMail: 'second' });
    const { core, tap, removals } = world.session;
    expect(world.second).not.toBeNull();
    const secondId = world.second?.id;
    const [thread] = (await core.listThreads({ view: 'inbox', accountId: secondId })).items;
    expect(thread).toBeDefined();
    if (thread === undefined) {
      return;
    }
    await core.createTask({ threadId: thread.id, priority: 'high' });
    const queryClient = await renderApp(world.session.client, world.session.services);
    await findRowFor(A_SUBJECT, SYNC_TIMEOUT);
    await chooseAccount(ALL, B_NAME);
    await openTasksTab();
    await waitFor(() => {
      expect(taskRowLabels().some((label) => label.includes(B_SUBJECT))).toBe(true);
    });
    const held = tap.holdReply(SEARCH_CHANNEL);
    await openSearchTab();
    await typeSearch(SEARCH_TEXT);
    await findRowFor(B_SUBJECT);
    await held.reached;
    const before = tap.calls(SEARCH_CHANNEL).length;

    await removeThroughPicker(world.secondMailbox.email, B_NAME);
    await waitFor(() => {
      expect(cachedAccountIds(queryClient)).toEqual([world.first.id]);
    });
    await leaveAccounts();

    expect(await findRowFor(A_SUBJECT)).toBeTruthy();
    expect(scopeControl(ALL)).not.toBeNull();
    expect(queryRowFor(B_SUBJECT)).toBeNull();
    held.release();
    await waitForNewServerAnswer(tap, before);
    await waitFor(() => {
      expect([...removals.pending()]).toEqual([]);
    }, SEARCH_TIMEOUT);
    expect(tap.calls(SEARCH_CHANNEL)[before - 1]).toMatchObject({ accountId: secondId });
    expect(unscopedSearchesAfter(tap, before)).toEqual([SEARCH_TEXT]);
    expect(queryRowFor(B_OLD_SUBJECT)).toBeNull();
    expect(queryRowFor(B_SUBJECT)).toBeNull();
    await openTasksTab();
    expect(scopeControl(ALL)).not.toBeNull();
    expect(taskRowLabels().filter((label) => label.includes(B_SUBJECT))).toEqual([]);
    await fireEvent.press(screen.getByRole('button', { name: 'Pošta' }));
    expect(await findRowFor(A_SUBJECT)).toBeTruthy();
    expect(scopeControl(ALL)).not.toBeNull();
    expect(queryRowFor(B_SUBJECT)).toBeNull();
  });

  it('removes an account during a search in Všetky účty', async () => {
    const world = await startTwoAccounts(cleanups, { oldMail: 'second' });
    expect(world.second).not.toBeNull();
    const { core, tap, removals } = world.session;
    const held = tap.holdReply(SEARCH_CHANNEL);
    const queryClient = await searchBoth(world);
    await held.reached;
    const before = tap.calls(SEARCH_CHANNEL).length;

    await removeThroughPicker(world.secondMailbox.email);
    await waitFor(() => {
      expect(cachedAccountIds(queryClient)).toEqual([world.first.id]);
    });
    await leaveAccounts();

    await waitFor(() => {
      expect(queryRowFor(B_SUBJECT)).toBeNull();
    });
    expect(queryRowFor(A_SUBJECT)).not.toBeNull();
    await waitFor(() => {
      expect(tap.calls(SEARCH_CHANNEL).length).toBeGreaterThan(before);
    }, SEARCH_TIMEOUT);
    expect(unscopedSearchesAfter(tap, before)).toEqual([SEARCH_TEXT]);
    expect((await core.listAccounts()).map(({ id }) => id)).toEqual([world.first.id]);
    held.release();
    await waitForNewServerAnswer(tap, before);
    await waitFor(() => {
      expect([...removals.pending()]).toEqual([]);
    }, SEARCH_TIMEOUT);
    expect(queryRowFor(B_OLD_SUBJECT)).toBeNull();
    expect(queryRowFor(A_SUBJECT)).not.toBeNull();
  });

  it('removes merged server rows of a removed account when the accounts refetch fails', async () => {
    const world = await startTwoAccounts(cleanups, { oldMail: 'both' });
    expect(world.second).not.toBeNull();
    const { tap } = world.session;
    await searchBoth(world);
    await waitFor(() => {
      expect(showsServerRow(B_OLD_SUBJECT)).toBe(true);
      expect(showsServerRow(A_OLD_SUBJECT)).toBe(true);
    }, SEARCH_TIMEOUT);
    const searches = tap.calls(SEARCH_CHANNEL).length;
    const accountLists = tap.calls(ACCOUNTS_CHANNEL).length;
    tap.refuse(ACCOUNTS_CHANNEL);
    tap.refuse(LIST_CHANNEL);

    await removeThroughPicker(world.secondMailbox.email);
    await leaveAccounts();

    await waitFor(() => {
      expect(showsServerRow(B_OLD_SUBJECT)).toBe(false);
      expect(queryRowFor(B_SUBJECT)).toBeNull();
    });
    expect(tap.calls(ACCOUNTS_CHANNEL).length).toBeGreaterThan(accountLists);
    await waitForNewServerAnswer(tap, searches);
    expect(unscopedSearchesAfter(tap, searches)).toEqual([SEARCH_TEXT]);
    expect(localRowLabels().filter((label) => label.includes(A_OLD_SUBJECT))).toHaveLength(1);
    expect(showsServerRow(A_OLD_SUBJECT)).toBe(false);
    expect(showsServerRow(B_OLD_SUBJECT)).toBe(false);
    expect(queryRowFor(B_OLD_SUBJECT)).toBeNull();
    expect(queryRowFor(B_SUBJECT)).toBeNull();
    expect(queryRowFor(A_SUBJECT)).not.toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Pošta' }));
    expect(await findRowFor(A_SUBJECT)).toBeTruthy();
    expect(queryRowFor(B_SUBJECT)).toBeNull();
  });

  it('drops a server answer that arrives before the accounts refetch', async () => {
    const world = await startTwoAccounts(cleanups, { oldMail: 'both' });
    expect(world.second).not.toBeNull();
    const { tap, removals } = world.session;
    const heldSearch = tap.holdReply(SEARCH_CHANNEL);
    await searchBoth(world);
    await heldSearch.reached;
    const before = tap.calls(SEARCH_CHANNEL).length;
    const heldAccounts = tap.holdRequest(ACCOUNTS_CHANNEL, () => true, Number.POSITIVE_INFINITY);

    await removeThroughPicker(world.secondMailbox.email);
    await leaveAccounts();
    await waitFor(() => {
      expect(queryRowFor(B_SUBJECT)).toBeNull();
    });
    heldSearch.release();

    await waitFor(() => {
      expect(screen.queryByText(SERVER_PENDING)).toBeNull();
      expect(queryRowFor(A_OLD_SUBJECT)).not.toBeNull();
    }, SEARCH_TIMEOUT);
    expect(unscopedSearchesAfter(tap, before)).toEqual([SEARCH_TEXT]);
    expect(queryRowFor(B_OLD_SUBJECT)).toBeNull();
    expect(queryRowFor(B_SUBJECT)).toBeNull();
    heldAccounts.release();
    await waitFor(() => {
      expect(scopeControl(ALL)).not.toBeNull();
      expect([...removals.pending()]).toEqual([]);
    }, SEARCH_TIMEOUT);
    expect(queryRowFor(B_OLD_SUBJECT)).toBeNull();
  });
});
