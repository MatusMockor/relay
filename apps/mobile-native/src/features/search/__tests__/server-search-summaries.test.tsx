import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { settleModal } from '../../../../test/support/composer-driver';
import { demoClientWith } from '../../../../test/support/demo-threads';
import { rowFor, rowLabelOf } from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';
import { openSearchTab, typeSearch } from '../../../../test/support/search-driver';
import {
  archiveLocalThread,
  markUnread,
  SERVER_WAIT,
  serverRowLabels,
} from '../../../../test/support/server-search-driver';

const LOCAL_DPH = 'Podklady k DPH za október';
const UNREAD = 'Neprečítané';

describe('server search summaries', () => {
  it('shows the fresh local state of a thread the server also found', async () => {
    await renderApp(
      demoClientWith(
        (state) => {
          markUnread(state, LOCAL_DPH);
          archiveLocalThread(state, LOCAL_DPH);
        },
        { serverSearch: { delayMs: 50 } },
      ),
    );
    await openSearchTab();
    await typeSearch('DPH');
    await waitFor(() => {
      expect(serverRowLabels()).toHaveLength(2);
    }, SERVER_WAIT);
    expect(rowLabelOf(rowFor(LOCAL_DPH))).toContain(UNREAD);

    await fireEvent.press(rowFor(LOCAL_DPH));
    await settleModal();
    expect(await screen.findByRole('header', { name: LOCAL_DPH })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Späť' }));

    await waitFor(() => {
      expect(rowLabelOf(rowFor(LOCAL_DPH))).not.toContain(UNREAD);
    }, SERVER_WAIT);
    expect(serverRowLabels().join(' ')).not.toContain(LOCAL_DPH);
  });
});
