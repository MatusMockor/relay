import { act, screen, waitFor } from '@testing-library/react-native';
import { demoClientWith } from '../../../../test/support/demo-threads';
import { renderApp } from '../../../../test/support/render-app';
import { gatedLists } from '../../../../test/support/search-driver';
import {
  addTaskThreads,
  archiveBulkThreads,
  inTaskOrder,
  openTasksTab,
  shownTaskThreadIds,
} from '../../../../test/support/tasks-driver';

const EMPTY = 'Žiadne úlohy.';
const LOADING = 'Načítavam úlohy...';

describe('task pages', () => {
  it('loads further pages until inbox tasks show when a page holds only archived ones', async () => {
    const lists = gatedLists((params) => params.view === 'tasks' && params.cursor !== undefined);
    const client = demoClientWith(
      (state) => {
        addTaskThreads(state, 205, 'urgent');
        archiveBulkThreads(state);
      },
      { threadList: { gate: lists.threadList.gate, tasksInEveryState: true } },
    );
    const first = await client.listThreads({ view: 'tasks', limit: 200 });
    expect(first.nextCursor).not.toBeNull();
    expect(first.items.every(({ state }) => state === 'done')).toBe(true);
    const everything = await client.listThreads({ view: 'tasks', limit: 300 });
    const inbox = everything.items.filter(({ state }) => state === 'inbox');
    expect(inbox.length).toBeGreaterThan(0);
    await renderApp(client);
    await screen.findByRole('button', { name: 'Úlohy' });

    await openTasksTab();
    await waitFor(() => {
      expect(lists.requested()).toBe(true);
    });

    expect(screen.queryByText(EMPTY)).toBeNull();
    expect(screen.getByText(LOADING)).toBeTruthy();

    await act(() => {
      lists.release();
    });

    await waitFor(() => {
      expect(shownTaskThreadIds(inbox)).toEqual(inTaskOrder(inbox).map(({ id }) => id));
    });
    expect(screen.queryByText(EMPTY)).toBeNull();
  });
});
