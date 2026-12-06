import { screen } from '@testing-library/react-native';
import {
  auditedClient,
  gestureActionsOf,
  pressButton,
} from '../../../test/support/accessibility-screens';
import { ACCOUNTS_TITLE, openAccountsFromPicker } from '../../../test/support/accounts-driver';
import { NEWSLETTER_SUBJECT } from '../../../test/support/demo-threads';
import { findRowFor } from '../../../test/support/inbox-driver';
import { renderApp } from '../../../test/support/render-app';
import { openSearchTab, typeSearch } from '../../../test/support/search-driver';
import { SERVER_TITLE, SERVER_WAIT } from '../../../test/support/server-search-driver';
import {
  shownTabs,
  tabBarCollapsable,
  tabCountsPerTabBar,
} from '../../../test/support/tab-bar-driver';
import { openTasksTab, sectionHeadings, TASKS_TITLE } from '../../../test/support/tasks-driver';

const TABS = ['Pošta', 'Úlohy', 'Hľadať'];
const SECTION_HEADING = /^[^,]+, \d+ konverzáci/;

const renderInbox = async (): Promise<void> => {
  await renderApp(auditedClient());
  await findRowFor(NEWSLETTER_SUBJECT);
};

describe('accessibility semantics', () => {
  it('keeps the tab buttons in a tab bar that iOS does not flatten away', async () => {
    await renderInbox();
    expect(tabCountsPerTabBar()).toEqual([TABS.length]);
    expect(tabBarCollapsable()).toEqual([false]);
    expect(shownTabs()).toEqual(
      TABS.map((label, index) => ({ label, role: 'button', selected: index === 0 })),
    );

    await openSearchTab();

    expect(shownTabs().map(({ selected }) => selected)).toEqual([false, false, true]);
  });

  it('marks screen and section titles as headers', async () => {
    await renderInbox();
    expect(screen.getByRole('header', { name: 'Doručená pošta' })).toBeTruthy();

    await openTasksTab();
    await screen.findAllByTestId('task-row');
    expect(screen.getByRole('header', { name: TASKS_TITLE })).toBeTruthy();
    expect(sectionHeadings()).toEqual(
      expect.arrayContaining([expect.stringMatching(SECTION_HEADING)]),
    );

    await openSearchTab();
    expect(screen.getByRole('header', { name: 'Hľadať' })).toBeTruthy();
    await typeSearch('DPH');
    expect(await screen.findByRole('header', { name: SERVER_TITLE }, SERVER_WAIT)).toBeTruthy();

    await pressButton('Pošta');
    await openAccountsFromPicker();
    expect(screen.getByRole('header', { name: ACCOUNTS_TITLE })).toBeTruthy();
  });

  it('offers every gesture as a VoiceOver action', async () => {
    await renderInbox();
    const inboxActions = gestureActionsOf(screen.getAllByTestId('thread-row'));
    expect(inboxActions.length).toBeGreaterThan(0);
    inboxActions.forEach((actions) => {
      expect(actions).toEqual([
        { name: 'done', label: 'Hotovo' },
        { name: 'remind', label: 'Pripomenúť' },
      ]);
    });

    await openTasksTab();
    const taskActions = gestureActionsOf(await screen.findAllByTestId('task-row'));
    expect(taskActions.length).toBeGreaterThan(0);
    taskActions.forEach((actions) => {
      expect(actions).toEqual([{ name: 'complete', label: 'Dokončiť úlohy' }]);
    });
  });
});
