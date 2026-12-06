import { createDemoMailClient } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { demoClientWith } from '../../../../test/support/demo-threads';
import { chooseAccount, queryRowFor } from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';
import { openSearchTab, typeSearch } from '../../../../test/support/search-driver';
import {
  addArchivedThread,
  type GatedServer,
  gatedServer,
  SERVER_WAIT,
  serverRowLabels,
  serverSection,
} from '../../../../test/support/server-search-driver';

const ONE_RESULT = 'Na serveri: 1 výsledok';
const TWO_RESULTS = 'Na serveri: 2 výsledky';

const spyOnAnnouncements = () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  announce.mockClear();
  return announce;
};

const timesSpoken = (announce: ReturnType<typeof spyOnAnnouncements>, text: string): number =>
  announce.mock.calls.filter(([spoken]) => spoken === text).length;

const STALE_WAIT = { timeout: 600, interval: 25 };

const releaseAndExpectNothing = async (
  server: GatedServer,
  answers: number,
  stale: () => boolean,
): Promise<void> => {
  await act(() => {
    server.release();
  });
  await waitFor(() => {
    expect(server.answered()).toBe(answers);
  }, SERVER_WAIT);
  await expect(
    waitFor(() => {
      expect(stale()).toBe(true);
    }, STALE_WAIT),
  ).rejects.toThrow();
};

describe('late server search answers', () => {
  it('never shows the held answer of an older text', async () => {
    const announce = spyOnAnnouncements();
    const server = gatedServer();
    server.hold((request) => request.q === 'DPH');
    await renderApp(createDemoMailClient({ serverSearch: server.options }));
    await openSearchTab();
    await typeSearch('DPH');
    await waitFor(() => {
      expect(server.holding()).toBe(true);
    }, SERVER_WAIT);

    await typeSearch('zmluva');
    await waitFor(() => {
      expect(serverRowLabels()).toEqual([expect.stringContaining('Rámcová zmluva 2025')]);
    }, SERVER_WAIT);
    await releaseAndExpectNothing(
      server,
      2,
      () => queryRowFor('DPH 09/2025') !== null || timesSpoken(announce, TWO_RESULTS) > 0,
    );

    expect(serverRowLabels()).toEqual([expect.stringContaining('Rámcová zmluva 2025')]);
    expect(queryRowFor('DPH 09/2025')).toBeNull();
    expect(queryRowFor('DPH 08/2025')).toBeNull();
    expect(timesSpoken(announce, ONE_RESULT)).toBe(1);
    expect(timesSpoken(announce, TWO_RESULTS)).toBe(0);
  });

  it('ignores a held answer after a scope change and after clearing', async () => {
    const announce = spyOnAnnouncements();
    const server = gatedServer();
    server.hold((request) => request.accountId === undefined);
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
            id: 'ar-pen-efa',
            account: 'efa',
            subject: 'Atrament eFabrica',
          });
        },
        { serverSearch: server.options },
      ),
    );
    await openSearchTab();
    await typeSearch('kalamár');
    await waitFor(() => {
      expect(server.holding()).toBe(true);
    }, SERVER_WAIT);

    await chooseAccount('Všetky účty', 'eFabrica');
    await waitFor(() => {
      expect(serverRowLabels()).toEqual([expect.stringContaining('Kalamár eFabrica')]);
    }, SERVER_WAIT);
    await releaseAndExpectNothing(
      server,
      2,
      () => queryRowFor('Kalamár Freelance') !== null || timesSpoken(announce, TWO_RESULTS) > 0,
    );

    expect(serverRowLabels()).toEqual([expect.stringContaining('Kalamár eFabrica')]);
    expect(queryRowFor('Kalamár Freelance')).toBeNull();
    expect(timesSpoken(announce, ONE_RESULT)).toBe(1);
    expect(timesSpoken(announce, TWO_RESULTS)).toBe(0);

    server.hold((request) => request.q === 'atrament');
    await typeSearch('atrament');
    await waitFor(() => {
      expect(server.holding()).toBe(true);
    }, SERVER_WAIT);
    await fireEvent.press(screen.getByRole('button', { name: 'Vymazať hľadanie' }));
    const spokenBefore = announce.mock.calls.length;
    const spokenOnServer = (): number =>
      announce.mock.calls.slice(spokenBefore).filter(([spoken]) => spoken.startsWith('Na serveri'))
        .length;
    await releaseAndExpectNothing(
      server,
      3,
      () =>
        serverSection() !== null ||
        queryRowFor('Atrament eFabrica') !== null ||
        spokenOnServer() > 0,
    );

    expect(serverSection()).toBeNull();
    expect(screen.queryAllByTestId('thread-row')).toHaveLength(0);
    expect(spokenOnServer()).toBe(0);
  });
});
