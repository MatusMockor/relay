import { createDemoMailClient } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { z } from 'zod';
import { currentRouteName } from '../../../test/support/composer-driver';
import { NEWSLETTER_SUBJECT, threadIdOf } from '../../../test/support/demo-threads';
import { findRowFor } from '../../../test/support/inbox-driver';
import { renderApp } from '../../../test/support/render-app';
import { tabBars } from '../../../test/support/tab-bar-driver';
import { pushThread } from '../../../test/support/thread-actions-driver';
import { appToasts } from '../toasts';

const TAB_BAR_HEIGHT = 83;
const GAP = 8;
const TOAST = 'Úloha pridaná';

const BottomSchema = z.object({ bottom: z.number() });
const PointerEventsSchema = z.object({ pointerEvents: z.string() });

const toastBottom = (): number =>
  BottomSchema.parse(StyleSheet.flatten(screen.getByTestId('toast-host').props.style)).bottom;

const layOutTabBar = async (): Promise<void> => {
  const [bar] = tabBars();
  expect(bar).toBeDefined();
  if (bar === undefined) {
    return;
  }
  await fireEvent(bar, 'layout', {
    nativeEvent: { layout: { x: 0, y: 761, width: 390, height: TAB_BAR_HEIGHT } },
  });
};

const showToast = async (): Promise<void> => {
  await act(() => {
    appToasts.show(TOAST);
  });
  expect(screen.getByText(TOAST)).toBeTruthy();
};

describe('toasts and the tab bar', () => {
  it('switches tabs while a toast shows on Pošta', async () => {
    await renderApp(createDemoMailClient());
    await findRowFor(NEWSLETTER_SUBJECT);
    await layOutTabBar();
    await showToast();

    await fireEvent.press(screen.getByRole('button', { name: 'Úlohy' }));

    expect(await screen.findByRole('header', { name: 'Moje úlohy' })).toBeTruthy();
    expect(currentRouteName()).toBe('Tasks');
    expect(toastBottom()).toBe(TAB_BAR_HEIGHT + GAP);
  });

  it('sits above the tab bar on tab screens and above the safe area elsewhere', async () => {
    const client = createDemoMailClient();
    const threadId = await threadIdOf(client, NEWSLETTER_SUBJECT);
    expect(threadId).not.toBeNull();
    if (threadId === null) {
      return;
    }
    await renderApp(client);
    await findRowFor(NEWSLETTER_SUBJECT);
    await layOutTabBar();
    await showToast();

    expect(toastBottom()).toBe(TAB_BAR_HEIGHT + GAP);

    await pushThread(threadId, NEWSLETTER_SUBJECT);

    await waitFor(() => {
      expect(toastBottom()).toBe(GAP);
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Späť' }));

    await waitFor(() => {
      expect(toastBottom()).toBe(TAB_BAR_HEIGHT + GAP);
    });
  });

  it('lets touches outside the cards through', async () => {
    await renderApp(createDemoMailClient());
    await findRowFor(NEWSLETTER_SUBJECT);
    await showToast();

    const style = PointerEventsSchema.parse(
      StyleSheet.flatten(screen.getByTestId('toast-host').props.style),
    );

    expect(style.pointerEvents).toBe('box-none');
  });
});
