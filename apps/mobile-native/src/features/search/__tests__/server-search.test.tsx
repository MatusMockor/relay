import { OFFLINE_NOTE, PARTIAL_NOTE } from '@relay/client';
import { createDemoMailClient, type DemoServerSearchOptions } from '@relay/client/demo';
import type { ServerSearchStatus } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { settleModal } from '../../../../test/support/composer-driver';
import { demoClientWith } from '../../../../test/support/demo-threads';
import { chooseAccount, findRowFor, rowFor } from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';
import {
  gatedLists,
  isLocalSearch,
  openSearchTab,
  typeSearch,
} from '../../../../test/support/search-driver';
import {
  addArchivedThread,
  archiveLocalThread,
  indexOfRow,
  SERVER_FAILED,
  SERVER_PENDING,
  SERVER_TITLE,
  SERVER_WAIT,
  serverRowLabels,
  serverSection,
} from '../../../../test/support/server-search-driver';
import { rootNavigation } from '../../../navigation/root-navigation';

const LOCAL_DPH = 'Podklady k DPH za október';
const ARCHIVED_DPH = ['DPH 09/2025', 'DPH 08/2025'];

const answering = (status: ServerSearchStatus) => {
  const asked = { count: 0 };
  const options: DemoServerSearchOptions = {
    delayMs: 50,
    status: () => {
      asked.count += 1;
      return status;
    },
  };
  return { asked, options };
};

const expectServerRows = async (subjects: readonly string[]): Promise<void> => {
  await waitFor(() => {
    expect(serverRowLabels()).toHaveLength(subjects.length);
  }, SERVER_WAIT);
  subjects.forEach((subject, index) => {
    expect(serverRowLabels()[index]).toContain(subject);
  });
};

describe('search on the mail server', () => {
  it('shows server results after the local ones', async () => {
    const lists = gatedLists((params) => isLocalSearch(params) && params.q === 'DPH');
    const server = answering('ok');
    await renderApp(
      createDemoMailClient({ threadList: lists.threadList, serverSearch: server.options }),
    );
    await openSearchTab();

    await typeSearch('DPH');
    await waitFor(() => {
      expect(lists.requested()).toBe(true);
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 600)));

    expect(server.asked.count).toBe(0);
    expect(serverSection()).toBeNull();

    await act(() => {
      lists.release();
    });

    expect(await findRowFor(LOCAL_DPH)).toBeTruthy();
    await expectServerRows(ARCHIVED_DPH);
    expect(screen.getByRole('header', { name: SERVER_TITLE })).toBeTruthy();
    expect(indexOfRow(LOCAL_DPH)).toBeLessThan(indexOfRow('DPH 09/2025'));
    expect(server.asked.count).toBe(1);

    await fireEvent.press(rowFor('DPH 09/2025'));
    await settleModal();

    expect(await screen.findByRole('header', { name: 'DPH 09/2025' })).toBeTruthy();
    expect(rootNavigation.getCurrentRoute()?.params).toMatchObject({ origin: 'search' });
  });

  it('shows a thread found locally and on the server once', async () => {
    const server = answering('ok');
    await renderApp(
      demoClientWith(
        (state) => {
          archiveLocalThread(state, LOCAL_DPH);
        },
        { serverSearch: server.options },
      ),
    );
    await openSearchTab();

    await typeSearch('DPH');

    await expectServerRows(ARCHIVED_DPH);
    expect(rowFor(LOCAL_DPH)).toBeTruthy();
    expect(serverRowLabels().join(' ')).not.toContain(LOCAL_DPH);
  });

  it('shows the pending state and announces it', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await renderApp(createDemoMailClient({ serverSearch: { delayMs: 500 } }));
    await openSearchTab();

    await typeSearch('DPH');

    const pending = await screen.findByText(SERVER_PENDING, {}, SERVER_WAIT);
    expect(pending).toHaveProp('accessibilityLiveRegion', 'polite');
    expect(announce).toHaveBeenCalledWith(SERVER_PENDING);
    expect(screen.getByRole('header', { name: SERVER_TITLE })).toBeTruthy();
    expect(serverRowLabels()).toEqual([]);

    await expectServerRows(ARCHIVED_DPH);
    expect(screen.queryByText(SERVER_PENDING)).toBeNull();
  });

  it('shows the partial note', async () => {
    const server = answering('partial');
    await renderApp(createDemoMailClient({ serverSearch: server.options }));
    await openSearchTab();

    await typeSearch('DPH');

    await expectServerRows(ARCHIVED_DPH);
    expect(screen.getByText(PARTIAL_NOTE)).toBeTruthy();
    expect(screen.queryByText(OFFLINE_NOTE)).toBeNull();
  });

  it('shows the error with a retry for a failed request', async () => {
    const failure = { on: true };
    await renderApp(
      createDemoMailClient({ serverSearch: { delayMs: 50, fails: () => failure.on } }),
    );
    await openSearchTab();

    await typeSearch('DPH');

    expect(await screen.findByText(SERVER_FAILED, {}, SERVER_WAIT)).toBeTruthy();
    expect(serverRowLabels()).toEqual([]);
    expect(await findRowFor(LOCAL_DPH)).toBeTruthy();

    failure.on = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Skúsiť znova' }));

    expect(screen.queryByText(SERVER_FAILED)).toBeNull();
    expect(screen.getByText(SERVER_PENDING)).toBeTruthy();
    await expectServerRows(ARCHIVED_DPH);
  });

  it('shows nothing for a skipped answer', async () => {
    const server = answering('skipped');
    await renderApp(createDemoMailClient({ serverSearch: server.options }));
    await openSearchTab();

    await typeSearch('DPH');

    await waitFor(() => {
      expect(server.asked.count).toBe(1);
    }, SERVER_WAIT);
    expect(serverSection()).toBeNull();
    expect(screen.queryByText(SERVER_FAILED)).toBeNull();
    expect(screen.queryByText(SERVER_TITLE)).toBeNull();
    expect(await findRowFor(LOCAL_DPH)).toBeTruthy();
  });

  it('clears server results on retry, scope change and clear', async () => {
    const failure = { on: false };
    await renderApp(
      demoClientWith(
        (state) => {
          addArchivedThread(state, {
            id: 'ar-ink-efa',
            account: 'efa',
            subject: 'Kalamár eFabrica',
          });
          addArchivedThread(state, {
            id: 'ar-ink-fl',
            account: 'fl',
            subject: 'Kalamár Freelance',
          });
          addArchivedThread(state, {
            id: 'ar-pen-fl',
            account: 'fl',
            subject: 'Atrament Freelance',
          });
        },
        { serverSearch: { delayMs: 500, fails: () => failure.on } },
      ),
    );
    await openSearchTab();
    await chooseAccount('Všetky účty', 'eFabrica');
    await typeSearch('kalamár');
    await expectServerRows(['Kalamár eFabrica']);

    await chooseAccount('eFabrica', 'Freelance');

    expect(serverRowLabels()).toEqual([]);
    await expectServerRows(['Kalamár Freelance']);

    await fireEvent.press(screen.getByRole('button', { name: 'Vymazať hľadanie' }));

    expect(serverSection()).toBeNull();
    expect(screen.queryAllByTestId('thread-row')).toHaveLength(0);

    failure.on = true;
    await typeSearch('atrament');
    expect(await screen.findByText(SERVER_FAILED, {}, SERVER_WAIT)).toBeTruthy();
    failure.on = false;

    await fireEvent.press(screen.getByRole('button', { name: 'Skúsiť znova' }));

    expect(screen.queryByText(SERVER_FAILED)).toBeNull();
    expect(serverRowLabels()).toEqual([]);
    expect(screen.getByText(SERVER_PENDING)).toBeTruthy();
    await expectServerRows(['Atrament Freelance']);
  });

  it('shows nothing for an unsupported client', async () => {
    const server = answering('unsupported');
    await renderApp(createDemoMailClient({ serverSearch: server.options }));
    await openSearchTab();
    await typeSearch('DPH');
    await waitFor(() => {
      expect(server.asked.count).toBe(1);
    }, SERVER_WAIT);

    await typeSearch('vianoce');

    expect(await screen.findByText('Nič sme nenašli')).toBeTruthy();
    await act(() => new Promise((resolve) => setTimeout(resolve, 600)));
    expect(server.asked.count).toBe(1);
    expect(serverSection()).toBeNull();
    expect(screen.queryByText(SERVER_PENDING)).toBeNull();
  });
});
