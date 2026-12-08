import { createDemoMailClient } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { demoClientWith } from '../../../../test/support/demo-threads';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';
import { isLocalSearch, openSearchTab, typeSearch } from '../../../../test/support/search-driver';
import {
  archiveLocalThread,
  gatedServer,
  LOCAL_FAILED,
  LOCAL_RETRY,
  localRowLabels,
  SERVER_WAIT,
  serverRowLabels,
} from '../../../../test/support/server-search-driver';

const LOCAL_DPH = 'Podklady k DPH za október';

describe('server search after a failed local search', () => {
  it('keeps the local error with its retry and still searches the server', async () => {
    const failure = { on: true };
    await renderApp(
      createDemoMailClient({
        serverSearch: { delayMs: 50 },
        threadList: {
          gate: (params) =>
            failure.on && isLocalSearch(params)
              ? Promise.reject(new Error('Zoznam zlyhal'))
              : undefined,
        },
      }),
    );
    await openSearchTab();

    await typeSearch('DPH');

    expect(await screen.findByText(LOCAL_FAILED)).toBeTruthy();
    await waitFor(() => {
      expect(serverRowLabels()).toHaveLength(2);
    }, SERVER_WAIT);
    expect(screen.getByText(LOCAL_FAILED)).toBeTruthy();

    failure.on = false;
    await fireEvent.press(screen.getByRole('button', { name: LOCAL_RETRY }));

    expect(await findRowFor('Podklady k DPH za október')).toBeTruthy();
    expect(screen.queryByText(LOCAL_FAILED)).toBeNull();
    expect(serverRowLabels()).toHaveLength(2);
  });

  it('keeps a local thread in the local section when the server answers after a retry', async () => {
    const failure = { on: true };
    const server = gatedServer();
    server.hold((request) => request.q === 'DPH');
    await renderApp(
      demoClientWith(
        (state) => {
          archiveLocalThread(state, LOCAL_DPH);
        },
        {
          serverSearch: server.options,
          threadList: {
            gate: (params) =>
              failure.on && isLocalSearch(params)
                ? Promise.reject(new Error('Zoznam zlyhal'))
                : undefined,
          },
        },
      ),
    );
    await openSearchTab();
    await typeSearch('DPH');
    expect(await screen.findByText(LOCAL_FAILED)).toBeTruthy();
    await waitFor(() => {
      expect(server.holding()).toBe(true);
    }, SERVER_WAIT);

    failure.on = false;
    await fireEvent.press(screen.getByRole('button', { name: LOCAL_RETRY }));
    expect(await findRowFor(LOCAL_DPH)).toBeTruthy();
    await act(() => {
      server.release();
    });

    await waitFor(() => {
      expect(serverRowLabels()).toHaveLength(2);
    }, SERVER_WAIT);
    expect(serverRowLabels().filter((label) => label.includes(LOCAL_DPH))).toEqual([]);
    expect(localRowLabels().filter((label) => label.includes(LOCAL_DPH))).toHaveLength(1);
  });
});
