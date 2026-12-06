import { screen } from '@testing-library/react-native';
import {
  auditedClient,
  auditedTabs,
  gestureActionsOf,
  tabBarRoles,
} from '../../../test/support/accessibility-screens';
import { NEWSLETTER_SUBJECT } from '../../../test/support/demo-threads';
import { findRowFor } from '../../../test/support/inbox-driver';
import { renderApp } from '../../../test/support/render-app';
import { openSearchTab, typeSearch } from '../../../test/support/search-driver';
import { SERVER_TITLE, SERVER_WAIT } from '../../../test/support/server-search-driver';
import { openTasksTab, sectionHeadings, TASKS_TITLE } from '../../../test/support/tasks-driver';

const TABS = ['Pošta', 'Úlohy', 'Hľadať'];
const SECTION_HEADING = /^[^,]+, \d+ konverzáci/;

const renderInbox = async (): Promise<void> => {
  await renderApp(auditedClient());
  await findRowFor(NEWSLETTER_SUBJECT);
};

describe('accessibility semantics', () => {
  it('announces the tab bar buttons as tabs with the selected one', async () => {
    await renderInbox();
    expect(auditedTabs()).toEqual(
      TABS.map((label, index) => ({ label, role: 'tab', selected: index === 0 })),
    );
    expect(tabBarRoles()).toEqual([TABS.length]);

    await openSearchTab();

    expect(auditedTabs().map(({ selected }) => selected)).toEqual([false, false, true]);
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
