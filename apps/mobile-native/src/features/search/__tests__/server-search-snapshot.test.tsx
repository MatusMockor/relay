import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { demoClientWith } from '../../../../test/support/demo-threads';
import { expectNeverHappens } from '../../../../test/support/never-happens';
import { renderApp } from '../../../../test/support/render-app';
import {
  gatedLists,
  isLocalSearch,
  openSearchTab,
  typeSearch,
} from '../../../../test/support/search-driver';
import {
  addArchivedThread,
  rowLabels,
  SERVER_WAIT,
  serverRowLabels,
  serverSection,
} from '../../../../test/support/server-search-driver';

const INK = 'Kalamár eFabrica';

describe('server search after a cached local search', () => {
  it('waits for the refetch of a cached search before it searches the server', async () => {
    const hold = { on: false };
    const asked = { count: 0 };
    const lists = gatedLists(
      (params) => hold.on && isLocalSearch(params) && params.q === 'kalamár',
    );
    await renderApp(
      demoClientWith(
        (state) => {
          addArchivedThread(state, { id: 'ar-ink-efa', account: 'efa', subject: INK });
        },
        {
          threadList: lists.threadList,
          serverSearch: {
            delayMs: 50,
            status: () => {
              asked.count += 1;
              return 'ok';
            },
          },
        },
      ),
    );
    await openSearchTab();
    await typeSearch('kalamár');
    await waitFor(() => {
      expect(serverRowLabels()).toEqual([expect.stringContaining(INK)]);
    }, SERVER_WAIT);
    await fireEvent.press(screen.getByRole('button', { name: 'Vymazať hľadanie' }));
    hold.on = true;

    await typeSearch('kalamár');
    await waitFor(() => {
      expect(lists.requested()).toBe(true);
    });
    await expectNeverHappens(() => asked.count > 1);

    expect(asked.count).toBe(1);
    await act(() => {
      lists.release();
    });
    await waitFor(() => {
      expect(asked.count).toBe(2);
    }, SERVER_WAIT);
    await waitFor(() => {
      expect(rowLabels()).toEqual([expect.stringContaining(INK)]);
    });
    expect(serverRowLabels()).toEqual([]);
    expect(serverSection()).toBeNull();
  });
});
