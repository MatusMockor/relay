import { createDemoMailClient, demoIds } from '@relay/client/demo';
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
  BULK_SUBJECT,
  isLocalSearch,
  listedThreads,
  NOTHING_FOUND,
  openSearchTab,
  SEARCH_FIELD,
  SEARCH_HINT,
  SEARCHING,
  typeSearch,
  watchLists,
} from '../../../../test/support/search-driver';
import { offeredActions } from '../../../../test/support/thread-actions-driver';
import { rootNavigation } from '../../../navigation/root-navigation';

const ARCHIVED_INVOICE = 'Faktúra 2026/0142 za október';
const INBOX_INVOICE = 'Faktúra FA-2026-011 je 7 dní po splatnosti';

describe('search', () => {
  it('searches every folder in the selected account', async () => {
    const watched = watchLists(createDemoMailClient());
    await renderApp(watched.client);
    await openSearchTab();

    await typeSearch('faktúra');

    expect(await findRowFor(ARCHIVED_INVOICE)).toBeTruthy();
    expect(await findRowFor(INBOX_INVOICE)).toBeTruthy();

    await chooseAccount('Všetky účty', 'eFabrica');

    expect(await findRowFor(ARCHIVED_INVOICE)).toBeTruthy();
    expect(queryRowFor(INBOX_INVOICE)).toBeNull();
    expect(screen.getByLabelText(SEARCH_FIELD)).toHaveDisplayValue('faktúra');
    expect(watched.calls.filter(isLocalSearch)).toEqual([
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
    const watched = watchLists(
      createDemoMailClient(),
      (params) => isLocalSearch(params) && params.accountId === freelance,
    );
    await renderApp(watched.client);
    await openSearchTab();
    await chooseAccount('Všetky účty', 'eFabrica');
    await typeSearch('faktúra');
    expect(await findRowFor(ARCHIVED_INVOICE)).toBeTruthy();

    await chooseAccount('eFabrica', 'Freelance');

    await waitFor(() => {
      expect(watched.requested()).toBe(true);
    });
    expect(queryRowFor(ARCHIVED_INVOICE)).toBeNull();
    expect(screen.queryAllByTestId('thread-row')).toHaveLength(0);
    expect(screen.getByText(SEARCHING)).toBeTruthy();

    await act(() => {
      watched.release();
    });

    expect(await findRowFor(INBOX_INVOICE)).toBeTruthy();
    expect(screen.getAllByTestId('thread-row')).toHaveLength(1);
  });

  it('shows no rows of the previous text', async () => {
    const watched = watchLists(
      createDemoMailClient(),
      (params) => isLocalSearch(params) && params.q === 'obed',
    );
    await renderApp(watched.client);
    await openSearchTab();
    await typeSearch('faktúra');
    expect(await findRowFor(ARCHIVED_INVOICE)).toBeTruthy();

    await typeSearch('obed');

    expect(queryRowFor(ARCHIVED_INVOICE)).toBeNull();
    expect(screen.getByText(SEARCHING)).toBeTruthy();
    await waitFor(() => {
      expect(watched.requested()).toBe(true);
    });
    expect(screen.queryAllByTestId('thread-row')).toHaveLength(0);
    expect(screen.getByText(SEARCHING)).toBeTruthy();

    await act(() => {
      watched.release();
    });

    expect(await findRowFor('Nedeľný obed')).toBeTruthy();
    expect(queryRowFor(ARCHIVED_INVOICE)).toBeNull();
  });

  it('starts empty and explains no results', async () => {
    const watched = watchLists(createDemoMailClient());
    await renderApp(watched.client);
    await openSearchTab();

    expect(screen.getByLabelText(SEARCH_FIELD)).toHaveDisplayValue('');
    expect(screen.getByText(SEARCH_HINT)).toBeTruthy();
    expect(screen.queryAllByTestId('thread-row')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Vymazať hľadanie' })).toBeNull();

    await typeSearch('   ');
    await act(() => new Promise((resolve) => setTimeout(resolve, 250)));
    expect(screen.getByText(SEARCH_HINT)).toBeTruthy();
    expect(watched.calls.filter(isLocalSearch)).toEqual([]);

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
      expect(offeredActions()).toEqual(['Vrátiť do Doručenej pošty', 'Odpovedať']);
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
});
