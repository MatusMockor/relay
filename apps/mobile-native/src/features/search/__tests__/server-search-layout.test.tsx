import { createDemoMailClient } from '@relay/client/demo';
import { screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { z } from 'zod';
import { demoClientWith } from '../../../../test/support/demo-threads';
import { renderApp } from '../../../../test/support/render-app';
import { NOTHING_FOUND, openSearchTab, typeSearch } from '../../../../test/support/search-driver';
import { rowFor } from '../../../../test/support/inbox-driver';
import {
  addArchivedThread,
  archiveLocalThread,
  SERVER_PENDING,
  SERVER_WAIT,
  serverRowLabels,
  serverSection,
} from '../../../../test/support/server-search-driver';

const spyOnAnnouncements = () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  announce.mockClear();
  return announce;
};

const LOCAL_DPH = 'Podklady k DPH za október';

const ContentStyleSchema = z.object({
  contentContainerStyle: z.custom<StyleProp<ViewStyle>>(() => true),
});
const GrowSchema = z.object({ flexGrow: z.number() });

const listGrows = (): boolean => {
  const { contentContainerStyle } = ContentStyleSchema.parse(
    screen.getByTestId('thread-list').props,
  );
  return GrowSchema.safeParse(StyleSheet.flatten(contentContainerStyle)).data?.flexGrow === 1;
};

describe('server search layout and announcements', () => {
  it('shows the server section right after a compact empty line', async () => {
    await renderApp(
      demoClientWith(
        (state) => {
          addArchivedThread(state, {
            id: 'ar-ink-efa',
            account: 'efa',
            subject: 'Kalamár eFabrica',
          });
        },
        { serverSearch: { delayMs: 500 } },
      ),
    );
    await openSearchTab();

    await typeSearch('kalamár');

    expect(await screen.findByText(SERVER_PENDING, {}, SERVER_WAIT)).toBeTruthy();
    expect(screen.getByTestId('empty-line')).toHaveTextContent(NOTHING_FOUND);
    expect(listGrows()).toBe(false);
    expect(serverSection()).not.toBeNull();

    await waitFor(() => {
      expect(serverRowLabels()).toHaveLength(1);
    }, SERVER_WAIT);
    expect(screen.getByTestId('empty-line')).toHaveTextContent(NOTHING_FOUND);
    expect(listGrows()).toBe(false);
    expect(screen.getByTestId('thread-list')).toHaveProp('automaticallyAdjustKeyboardInsets', true);
  });

  it('keeps the short empty line when the server skips the search', async () => {
    const asked = { count: 0 };
    await renderApp(
      createDemoMailClient({
        serverSearch: {
          delayMs: 50,
          status: () => {
            asked.count += 1;
            return 'skipped';
          },
        },
      }),
    );
    await openSearchTab();

    await typeSearch('vianoce');

    await waitFor(() => {
      expect(asked.count).toBe(1);
    }, SERVER_WAIT);
    expect(screen.getByTestId('empty-line')).toHaveTextContent(NOTHING_FOUND);
    expect(listGrows()).toBe(false);
    expect(serverSection()).toBeNull();
  });

  it('announces how many results the server found', async () => {
    const announce = spyOnAnnouncements();
    await renderApp(createDemoMailClient({ serverSearch: { delayMs: 50 } }));
    await openSearchTab();

    await typeSearch('DPH');

    await waitFor(() => {
      expect(announce).toHaveBeenCalledWith('Na serveri: 2 výsledky');
    }, SERVER_WAIT);
    expect(announce).toHaveBeenCalledWith(SERVER_PENDING);
  });

  it('announces that the server found nothing', async () => {
    const announce = spyOnAnnouncements();
    await renderApp(createDemoMailClient({ serverSearch: { delayMs: 50 } }));
    await openSearchTab();

    await typeSearch('vianoce');

    await waitFor(() => {
      expect(announce).toHaveBeenCalledWith('Na serveri sme nič nenašli.');
    }, SERVER_WAIT);
    expect(serverSection()).toBeNull();
    expect(screen.getByTestId('empty-line')).toHaveTextContent(NOTHING_FOUND);
    expect(listGrows()).toBe(false);
    expect(announce.mock.calls.filter(([text]) => text === NOTHING_FOUND)).toHaveLength(1);
  });

  it('announces nothing new when every server hit is already listed', async () => {
    const announce = spyOnAnnouncements();
    await renderApp(
      demoClientWith(
        (state) => {
          archiveLocalThread(state, LOCAL_DPH);
        },
        { serverSearch: { delayMs: 50 } },
      ),
    );
    await openSearchTab();

    await typeSearch('Podklady');

    await waitFor(() => {
      expect(announce).toHaveBeenCalledWith('Na serveri nie je nič nové.');
    }, SERVER_WAIT);
    expect(announce).not.toHaveBeenCalledWith('Na serveri sme nič nenašli.');
    expect(rowFor(LOCAL_DPH)).toBeTruthy();
    expect(serverSection()).toBeNull();
  });
});
