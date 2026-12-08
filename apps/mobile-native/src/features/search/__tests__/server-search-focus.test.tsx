import { createDemoMailClient } from '@relay/client/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { renderApp } from '../../../../test/support/render-app';
import { openSearchTab, typeSearch } from '../../../../test/support/search-driver';
import {
  SERVER_PENDING,
  SERVER_WAIT,
  serverRowLabels,
} from '../../../../test/support/server-search-driver';

const hiddenServerRows = (): number => {
  const [section] = screen.queryAllByTestId('server-results', { includeHiddenElements: true });
  if (section === undefined) {
    return 0;
  }
  return within(section).queryAllByTestId('thread-row', { includeHiddenElements: true }).length;
};

describe('server search announcements on another screen', () => {
  it('stays silent while another tab is shown and keeps the results', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    const asked = { count: 0 };
    await renderApp(
      createDemoMailClient({
        serverSearch: {
          delayMs: 500,
          status: () => {
            asked.count += 1;
            return 'ok';
          },
        },
      }),
    );
    await openSearchTab();
    await typeSearch('DPH');
    expect(await screen.findByText(SERVER_PENDING, {}, SERVER_WAIT)).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Pošta' }));
    await waitFor(() => {
      expect(asked.count).toBe(1);
    }, SERVER_WAIT);
    await waitFor(() => {
      expect(hiddenServerRows()).toBe(2);
    });

    expect(announce).not.toHaveBeenCalledWith('Na serveri: 2 výsledky');
    await openSearchTab();
    expect(serverRowLabels()).toHaveLength(2);
    expect(announce).not.toHaveBeenCalledWith('Na serveri: 2 výsledky');
  });
});
