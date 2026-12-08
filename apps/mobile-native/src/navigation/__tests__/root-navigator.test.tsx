import type { MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient } from '@relay/client/demo';
import { queryKeys } from '@relay/client/react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  fillAccount,
  openAddAccount,
  submitAccount,
  typeInto,
} from '../../../test/support/account-form-driver';
import {
  currentRouteName,
  navigateInAct,
  stackRouteNames,
  stackRoutes,
} from '../../../test/support/composer-driver';
import { findRowFor } from '../../../test/support/inbox-driver';
import { renderApp } from '../../../test/support/render-app';
import { openSearchTab, SEARCH_FIELD, typeSearch } from '../../../test/support/search-driver';
import { closeComposedMail, reopenComposedMail } from '../../features/compose/composer-navigation';
import {
  resetComposerSessions,
  useComposerSessions,
} from '../../features/compose/composer-sessions';
import { rootNavigation } from '../root-navigation';

const tabButton = (name: string) => screen.getByRole('button', { name });

const PENDING_BASIS = { messageIdHeader: '<tabs@relay.test>', states: ['pending'] } as const;

afterEach(() => {
  resetComposerSessions();
});

interface FlakyAccounts {
  readonly client: MailClient;
  setFailing(failing: boolean): void;
}

const flakyAccounts = (): FlakyAccounts => {
  const demo = createDemoMailClient({ state: { ...buildDemoState(new Date()), accounts: [] } });
  const state = { failing: false };
  return {
    client: {
      ...demo,
      listAccounts: () =>
        state.failing ? Promise.reject(new Error('Jadro aplikácie nebeží.')) : demo.listAccounts(),
    },
    setFailing: (failing) => {
      state.failing = failing;
    },
  };
};

describe('RootNavigator', () => {
  it('keeps the navigation state when a background accounts refetch fails', async () => {
    const accounts = flakyAccounts();
    const queryClient = await renderApp(accounts.client);
    await openAddAccount();
    await typeInto('E-mail', 'jana@firma.sk');

    accounts.setFailing(true);
    await act(() => queryClient.refetchQueries({ queryKey: queryKeys.accounts() }));

    await waitFor(() => {
      expect(queryClient.getQueryState(queryKeys.accounts())?.status).toBe('error');
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.queryByText('Účty sa nepodarilo načítať')).toBeNull();
    expect(screen.getByLabelText('E-mail')).toHaveDisplayValue('jana@firma.sk');
  });

  it('shows the accounts error on the first load and retries', async () => {
    const accounts = flakyAccounts();
    accounts.setFailing(true);
    await renderApp(accounts.client);

    expect(await screen.findByText('Účty sa nepodarilo načítať')).toBeTruthy();

    accounts.setFailing(false);
    await fireEvent.press(screen.getByLabelText('Skúsiť znova'));

    expect(await screen.findByLabelText('Pridať IMAP účet')).toBeTruthy();
  });

  it('shows Pošta and Hľadať tabs', async () => {
    await renderApp(createDemoMailClient());
    await findRowFor('Obed v piatok?');
    expect(tabButton('Pošta')).toBeSelected();
    expect(tabButton('Hľadať')).not.toBeSelected();
    const list = screen.getByTestId('thread-list');
    await fireEvent.scroll(list, {
      nativeEvent: {
        contentOffset: { x: 0, y: 320 },
        contentSize: { width: 390, height: 2000 },
        layoutMeasurement: { width: 390, height: 700 },
      },
    });

    await openSearchTab();

    expect(tabButton('Hľadať')).toBeSelected();
    expect(tabButton('Pošta')).not.toBeSelected();
    expect(screen.getByRole('header', { name: 'Hľadať' })).toBeTruthy();
    expect(screen.queryByTestId('thread-list')).toBeNull();
    expect(screen.getByTestId('thread-list', { includeHiddenElements: true })).toBe(list);

    await fireEvent.press(tabButton('Pošta'));

    expect(tabButton('Pošta')).toBeSelected();
    expect(screen.getByTestId('thread-list')).toBe(list);
    expect(currentRouteName()).toBe('Mail');
    expect(stackRouteNames()).toEqual(['Main']);
  });

  it('opens the tabs after adding the first account', async () => {
    await renderApp(
      createDemoMailClient({ state: { ...buildDemoState(new Date()), accounts: [] } }),
    );
    await openAddAccount();
    await fillAccount('jana@firma.sk', 'tajne-heslo');

    await submitAccount();

    expect(await screen.findByRole('button', { name: 'Priečinok: Doručená pošta' })).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Main']);
    expect(currentRouteName()).toBe('Mail');
    expect(tabButton('Pošta')).toBeSelected();
    expect(tabButton('Hľadať')).not.toBeSelected();
  });

  it('opens a thread and its reply above Hľadať and returns to the same tab', async () => {
    const subject = 'Faktúra 2026/0142 za október';
    await renderApp(createDemoMailClient());
    await openSearchTab();
    await typeSearch('faktúra');
    await fireEvent.press(await findRowFor(subject));
    await screen.findByRole('header', { name: subject });
    await fireEvent.press(await screen.findByRole('button', { name: 'Odpovedať' }));
    await screen.findByRole('header', { name: 'Odpoveď' });
    expect(stackRouteNames()).toEqual(['Main', 'Thread', 'Compose']);
    const [opened] = Object.values(useComposerSessions.getState().sessions);
    expect(opened?.thread?.origin).toBe('search');
    if (opened === undefined) {
      return;
    }
    const mail = { session: opened.session, thread: opened.thread };

    await navigateInAct(() => {
      closeComposedMail(rootNavigation, mail);
    });

    await waitFor(() => {
      expect(stackRouteNames()).toEqual(['Main']);
    });
    expect(currentRouteName()).toBe('Search');
    expect(screen.getByLabelText(SEARCH_FIELD)).toHaveDisplayValue('faktúra');

    const reopened = useComposerSessions
      .getState()
      .reopen(mail, { notice: null, journalId: 'journal-tabs', warn: false, basis: PENDING_BASIS });
    await navigateInAct(() => {
      reopenComposedMail(rootNavigation, mail, reopened);
    });

    expect(await screen.findByRole('header', { name: 'Odpoveď' })).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Main', 'Thread', 'Compose']);
    expect(stackRoutes()[1]?.params).toEqual({ threadId: mail.thread?.threadId, origin: 'search' });
  });
});
