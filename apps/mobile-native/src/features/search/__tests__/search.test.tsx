import { createDemoMailClient, type DemoState, demoIds } from '@relay/client/demo';
import { queryKeys } from '@relay/client/react';
import type { ThreadPage } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { currentRouteName, settleModal } from '../../../../test/support/composer-driver';
import { demoClientWith } from '../../../../test/support/demo-threads';
import {
  chooseAccount,
  findRowFor,
  queryRowFor,
  reachListEnd,
} from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';
import {
  addBulkThreads,
  distinctListedThreads,
  BULK_SUBJECT,
  isLocalSearch,
  listedThreads,
  NOTHING_FOUND,
  openSearchTab,
  SEARCH_FIELD,
  SEARCH_HINT,
  SEARCHING,
  SEARCH_DELAY_MS,
  typeSearch,
  gatedLists,
} from '../../../../test/support/search-driver';
import { offeredActions } from '../../../../test/support/thread-actions-driver';
import { rootNavigation } from '../../../navigation/root-navigation';

const cachedSearchRows = (queryClient: QueryClient, q: string): number | undefined =>
  queryClient.getQueryData<ThreadPage>(
    queryKeys.threadList({ view: 'inbox', everywhere: true, q, limit: 200 }),
  )?.items.length;

const ARCHIVED_INVOICE = 'Faktúra 2026/0142 za október';
const INBOX_INVOICE = 'Faktúra FA-2026-011 je 7 dní po splatnosti';
const HOSTING_INVOICE = 'Faktúra za hosting servera';

const renameThread = (state: DemoState, from: string, to: string): void => {
  const record = [...state.threads.values()].find(({ summary }) => summary.subject === from);
  expect(record?.summary.state).toBe('inbox');
  if (record === undefined) {
    return;
  }
  record.summary = { ...record.summary, subject: to };
};

afterEach(() => {
  jest.useRealTimers();
});

describe('search', () => {
  it('searches every folder in the selected account', async () => {
    const lists = gatedLists();
    const client = demoClientWith(
      (state) => {
        renameThread(state, 'Obed v piatok?', HOSTING_INVOICE);
      },
      { threadList: lists.threadList },
    );
    const archive = (await client.listThreads({ view: 'archive', limit: 200 })).items;
    const inbox = (await client.listThreads({ view: 'inbox', limit: 200 })).items;
    const archived = archive.find(({ subject }) => subject === ARCHIVED_INVOICE);
    const received = inbox.find(({ subject }) => subject === HOSTING_INVOICE);
    expect(archived?.accountId).toBe(demoIds.account('efa'));
    expect(received?.accountId).toBe(demoIds.account('efa'));
    await renderApp(client);
    await openSearchTab();

    await typeSearch('faktúra');

    expect(await findRowFor(ARCHIVED_INVOICE)).toBeTruthy();
    expect(await findRowFor(HOSTING_INVOICE)).toBeTruthy();
    expect(await findRowFor(INBOX_INVOICE)).toBeTruthy();

    await chooseAccount('Všetky účty', 'eFabrica');

    expect(await findRowFor(ARCHIVED_INVOICE)).toBeTruthy();
    expect(await findRowFor(HOSTING_INVOICE)).toBeTruthy();
    expect(queryRowFor(INBOX_INVOICE)).toBeNull();
    expect(screen.getAllByTestId('thread-row')).toHaveLength(2);
    expect(screen.getByLabelText(SEARCH_FIELD)).toHaveDisplayValue('faktúra');
    expect(lists.calls.filter(isLocalSearch)).toEqual([
      { view: 'inbox', everywhere: true, q: 'faktúra', limit: 200 },
      {
        view: 'inbox',
        everywhere: true,
        q: 'faktúra',
        accountId: demoIds.account('efa'),
        limit: 200,
      },
    ]);
  });

  it('shows no rows of the previous account while searching the same text', async () => {
    const freelance = demoIds.account('fl');
    const lists = gatedLists((params) => isLocalSearch(params) && params.accountId === freelance);
    await renderApp(createDemoMailClient({ threadList: lists.threadList }));
    await openSearchTab();
    await chooseAccount('Všetky účty', 'eFabrica');
    await typeSearch('faktúra');
    expect(await findRowFor(ARCHIVED_INVOICE)).toBeTruthy();

    await chooseAccount('eFabrica', 'Freelance');

    await waitFor(() => {
      expect(lists.requested()).toBe(true);
    });
    expect(queryRowFor(ARCHIVED_INVOICE)).toBeNull();
    expect(screen.queryAllByTestId('thread-row')).toHaveLength(0);
    expect(screen.getByText(SEARCHING)).toBeTruthy();

    await act(() => {
      lists.release();
    });

    expect(await findRowFor(INBOX_INVOICE)).toBeTruthy();
    expect(screen.getAllByTestId('thread-row')).toHaveLength(1);
  });

  it('shows no rows of the previous text', async () => {
    const lists = gatedLists((params) => isLocalSearch(params) && params.q === 'obed');
    await renderApp(createDemoMailClient({ threadList: lists.threadList }));
    await openSearchTab();
    await typeSearch('faktúra');
    expect(await findRowFor(ARCHIVED_INVOICE)).toBeTruthy();

    await typeSearch('obed');

    expect(queryRowFor(ARCHIVED_INVOICE)).toBeNull();
    expect(screen.getByText(SEARCHING)).toBeTruthy();
    await waitFor(() => {
      expect(lists.requested()).toBe(true);
    });
    expect(screen.queryAllByTestId('thread-row')).toHaveLength(0);
    expect(screen.getByText(SEARCHING)).toBeTruthy();

    await act(() => {
      lists.release();
    });

    expect(await findRowFor('Nedeľný obed')).toBeTruthy();
    expect(queryRowFor(ARCHIVED_INVOICE)).toBeNull();
  });

  it('starts empty and explains no results', async () => {
    const lists = gatedLists();
    await renderApp(createDemoMailClient({ threadList: lists.threadList }));
    await openSearchTab();

    expect(screen.getByLabelText(SEARCH_FIELD)).toHaveDisplayValue('');
    expect(screen.getByText(SEARCH_HINT)).toBeTruthy();
    expect(screen.queryAllByTestId('thread-row')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Vymazať hľadanie' })).toBeNull();

    jest.useFakeTimers();
    await typeSearch('   ');
    await act(() => {
      jest.advanceTimersByTime(SEARCH_DELAY_MS * 2);
    });
    expect(screen.getByText(SEARCH_HINT)).toBeTruthy();
    expect(lists.calls.filter(isLocalSearch)).toEqual([]);
    jest.useRealTimers();

    await typeSearch('vianoce');

    expect(await screen.findByText(NOTHING_FOUND)).toBeTruthy();
    expect(screen.queryAllByTestId('thread-row')).toHaveLength(0);

    await fireEvent.press(screen.getByRole('button', { name: 'Vymazať hľadanie' }));

    expect(screen.getByLabelText(SEARCH_FIELD)).toHaveDisplayValue('');
    expect(screen.getByText(SEARCH_HINT)).toBeTruthy();
  });

  it('opens a result with actions for its state', async () => {
    const client = createDemoMailClient();
    const { items } = await client.listThreads({ view: 'archive' });
    const archived = items.find(({ subject }) => subject === ARCHIVED_INVOICE);
    expect(archived).toBeDefined();
    await renderApp(client);
    await openSearchTab();
    await typeSearch('faktúra');

    await fireEvent.press(await findRowFor(ARCHIVED_INVOICE));
    await settleModal();

    expect(await screen.findByRole('header', { name: ARCHIVED_INVOICE })).toBeTruthy();
    expect(rootNavigation.getCurrentRoute()?.params).toEqual({
      threadId: archived?.id,
      origin: 'search',
    });
    await waitFor(() => {
      expect(offeredActions()).toEqual(['Vrátiť do Doručenej pošty', 'Do koša', 'Odpovedať']);
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Späť' }));

    await waitFor(() => {
      expect(currentRouteName()).toBe('Search');
    });
    expect(screen.getByLabelText(SEARCH_FIELD)).toHaveDisplayValue('faktúra');
    expect(await findRowFor(ARCHIVED_INVOICE)).toBeTruthy();
  });

  it('loads more results at the end of the list', async () => {
    const client = demoClientWith((state) => {
      addBulkThreads(state, 205);
    });
    const everywhere = { view: 'inbox', everywhere: true, q: BULK_SUBJECT, limit: 300 } as const;
    expect((await client.listThreads(everywhere)).items).toHaveLength(205);
    await renderApp(client);
    await openSearchTab();
    await typeSearch(BULK_SUBJECT);
    await waitFor(() => {
      expect(listedThreads()).toBe(200);
    });

    await act(() => {
      reachListEnd();
    });

    await waitFor(() => {
      expect(listedThreads()).toBe(205);
    });
  });

  it('loads more for a new text while the previous text still loads more', async () => {
    const lists = gatedLists((params) => params.q === 'Hromadná' && params.cursor !== undefined);
    const client = demoClientWith(
      (state) => {
        addBulkThreads(state, 205);
      },
      { threadList: lists.threadList },
    );
    const queryClient = await renderApp(client);
    await openSearchTab();
    await typeSearch('Hromadná');
    await waitFor(() => {
      expect(listedThreads()).toBe(200);
    });
    await act(() => {
      reachListEnd();
    });
    await waitFor(() => {
      expect(lists.requested()).toBe(true);
    });

    await typeSearch(BULK_SUBJECT);
    await waitFor(() => {
      expect(screen.queryByText(SEARCHING)).toBeNull();
    });
    expect(listedThreads()).toBe(200);
    await act(() => {
      reachListEnd();
    });

    await waitFor(() => {
      expect(listedThreads()).toBe(205);
    });
    expect(
      lists.calls.filter(({ cursor }) => cursor !== undefined).map(({ q, cursor }) => [q, cursor]),
    ).toEqual([
      ['Hromadná', '200'],
      [BULK_SUBJECT, '200'],
    ]);
    await act(() => {
      lists.release();
    });
    await waitFor(() => {
      expect(cachedSearchRows(queryClient, 'Hromadná')).toBe(205);
    });

    expect(listedThreads()).toBe(205);
    expect(distinctListedThreads()).toBe(205);
  });
});
