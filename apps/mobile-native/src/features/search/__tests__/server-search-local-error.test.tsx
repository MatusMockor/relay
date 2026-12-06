import { createDemoMailClient } from '@relay/client/demo';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';
import { isLocalSearch, openSearchTab, typeSearch } from '../../../../test/support/search-driver';
import {
  LOCAL_FAILED,
  LOCAL_RETRY,
  SERVER_WAIT,
  serverRowLabels,
} from '../../../../test/support/server-search-driver';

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
});
