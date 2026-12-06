import type { MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import type { ThreadState, ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { z } from 'zod';
import {
  chooseFolder,
  findRowFor,
  rowFor,
  rowLabelOf,
} from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';
import {
  dismissSheet,
  holdSwipe,
  rowOffsetOf,
  swipeRow,
  swipeTestIdOf,
} from '../../../../test/support/swipe-driver';
import { toastAction } from '../../../../test/support/toast-driver';

const ActionsSchema = z.array(z.object({ name: z.string(), label: z.string().optional() }));

const firstThread = async (
  client: MailClient,
  view: 'inbox' | 'archive',
  match: (thread: ThreadSummary) => boolean = () => true,
): Promise<ThreadSummary | undefined> => {
  const { items } = await client.listThreads({ view, limit: 200 });
  const thread = items.find(match);
  expect(thread).toBeDefined();
  return thread;
};

const expectState = async (
  client: MailClient,
  thread: ThreadSummary,
  state: ThreadState,
  unread?: boolean,
): Promise<void> => {
  await waitFor(async () => {
    const current = (await client.getThread(thread.id)).thread;
    expect(current.state).toBe(state);
    expect(unread === undefined || current.unread === unread).toBe(true);
  });
};

const settle = (): Promise<void> =>
  act(
    () =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, 50);
      }),
  );

const openInbox = async (): Promise<{ client: MailClient; thread: ThreadSummary | undefined }> => {
  const client = createDemoMailClient();
  const thread = await firstThread(client, 'inbox', ({ unread }) => unread);
  await renderApp(client);
  if (thread !== undefined) {
    await findRowFor(thread.subject);
  }
  return { client, thread };
};

const expectUntouched = async (client: MailClient, thread: ThreadSummary): Promise<void> => {
  await settle();
  expect(screen.queryByText('Hotovo')).toBeNull();
  expect(screen.queryByRole('header', { name: 'Pripomenúť' })).toBeNull();
  await expectState(client, thread, 'inbox', true);
  expect(rowFor(thread.subject)).toBeTruthy();
  await waitFor(() => {
    expect(rowOffsetOf(thread.id)).toBe(0);
  });
};

describe('swipeable inbox rows', () => {
  it('swipes right past the threshold to Hotovo and offers Späť', async () => {
    const { client, thread } = await openInbox();
    if (thread === undefined) {
      return;
    }

    await swipeRow(thread.id, { translationX: 300 });

    expect(await screen.findByText('Hotovo')).toBeTruthy();
    await waitFor(() => {
      expect(() => rowFor(thread.subject)).toThrow();
    });
    await expectState(client, thread, 'done');

    await fireEvent.press(toastAction('Späť'));

    await findRowFor(thread.subject);
    await expectState(client, thread, 'inbox', true);
    await waitFor(() => {
      expect(rowLabelOf(rowFor(thread.subject))).toMatch(/^Neprečítané, /);
    });
  });

  it('returns the row on a short swipe', async () => {
    const { client, thread } = await openInbox();
    if (thread === undefined) {
      return;
    }

    await swipeRow(thread.id, { translationX: 60 });

    await expectUntouched(client, thread);
  });

  it('never acts on a vertical scroll', async () => {
    const { client, thread } = await openInbox();
    if (thread === undefined) {
      return;
    }

    await swipeRow(thread.id, { translationX: 240, translationY: 400 });

    await expectUntouched(client, thread);
  });

  it('ignores a swipe from the left edge', async () => {
    const { client, thread } = await openInbox();
    if (thread === undefined) {
      return;
    }

    expect(getByGestureTestId(swipeTestIdOf(thread.id)).config.hitSlop).toBeUndefined();
    const held = await holdSwipe(thread.id, { startX: 10, translationX: 300 });
    expect(rowOffsetOf(thread.id)).toBe(0);
    await held.release();

    await expectUntouched(client, thread);
  });

  it('returns the row when the gesture is cancelled', async () => {
    const { client, thread } = await openInbox();
    if (thread === undefined) {
      return;
    }

    await swipeRow(thread.id, { translationX: 300, ending: 'cancel' });

    await expectUntouched(client, thread);
  });

  it('swipes left to pick a reminder and returns the row when the sheet closes without a choice', async () => {
    const { client, thread } = await openInbox();
    if (thread === undefined) {
      return;
    }

    await swipeRow(thread.id, { translationX: -300 });

    expect(await screen.findByRole('header', { name: 'Pripomenúť' })).toBeTruthy();
    expect(rowOffsetOf(thread.id)).toBeLessThan(0);

    await dismissSheet('Pripomenúť');

    await waitFor(() => {
      expect(screen.queryByRole('header', { name: 'Pripomenúť' })).toBeNull();
    });
    await expectUntouched(client, thread);
  });

  it('has no swipes outside Doručená pošta', async () => {
    const client = createDemoMailClient();
    const archived = await firstThread(client, 'archive');
    if (archived === undefined) {
      return;
    }
    await renderApp(client);
    await screen.findByRole('button', { name: 'Priečinok: Doručená pošta' });

    await chooseFolder('Doručená pošta', 'Archív');

    const row = await findRowFor(archived.subject);
    expect(() => getByGestureTestId(swipeTestIdOf(archived.id))).toThrow();
    expect(ActionsSchema.parse(row.props.accessibilityActions)).toEqual([{ name: 'activate' }]);
  });

  it('offers the swipe actions to VoiceOver', async () => {
    const { client, thread } = await openInbox();
    if (thread === undefined) {
      return;
    }

    const row = rowFor(thread.subject);
    const labels = ActionsSchema.parse(row.props.accessibilityActions).map(({ label }) => label);
    expect(labels).toEqual(expect.arrayContaining(['Hotovo', 'Pripomenúť']));

    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'done' } });

    expect(await screen.findByText('Hotovo')).toBeTruthy();
    await expectState(client, thread, 'done');
  });
});
