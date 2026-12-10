import { DELETED_FOREVER } from '@relay/client/mobile';
import type { DemoState } from '@relay/client/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { pressAlertButton, spyOnAlert } from '../../../../test/support/composer-driver';
import { deleteForeverButton } from '../../../../test/support/delete-forever-driver';
import { demoClientWith } from '../../../../test/support/demo-threads';
import { queryRowFor } from '../../../../test/support/inbox-driver';
import { expectNeverHappens } from '../../../../test/support/never-happens';
import { renderApp } from '../../../../test/support/render-app';
import { openSearchTab, typeSearch } from '../../../../test/support/search-driver';
import {
  addArchivedThread,
  SERVER_WAIT,
  serverRowLabels,
  serverSection,
} from '../../../../test/support/server-search-driver';

const TRASHED_ID = 'ar-trashed-invoice';
const TRASHED = 'Stará faktúra za hosting';

const addTrashedOnServer = (state: DemoState): void => {
  addArchivedThread(state, { id: TRASHED_ID, account: 'efa', subject: TRASHED });
  const record = state.archive.get(TRASHED_ID);
  expect(record).toBeDefined();
  if (record === undefined) {
    return;
  }
  record.summary = { ...record.summary, state: 'trash' };
};

const openServerHit = async (): Promise<void> => {
  const section = serverSection();
  expect(section).not.toBeNull();
  if (section === null) {
    return;
  }
  await fireEvent.press(within(section).getByTestId('thread-row'));
  await screen.findByRole('header', { name: TRASHED });
};

describe('search after deleting a thread forever', () => {
  it('hides the deleted server hit from both result sources for the rest of the session', async () => {
    const alert = spyOnAlert();
    await renderApp(demoClientWith(addTrashedOnServer, { serverSearch: { delayMs: 50 } }));
    await openSearchTab();
    await typeSearch('faktúra za hosting');
    await waitFor(() => {
      expect(serverRowLabels()).toEqual([expect.stringContaining(TRASHED)]);
    }, SERVER_WAIT);
    await openServerHit();

    await fireEvent.press(deleteForeverButton());
    await pressAlertButton(alert, 'Vymazať natrvalo');

    expect(await screen.findByText(DELETED_FOREVER)).toBeTruthy();
    await screen.findByLabelText('Hľadať v pošte');
    await expectNeverHappens(() => queryRowFor(TRASHED) !== null);
    expect(serverRowLabels()).toEqual([]);
  });
});
