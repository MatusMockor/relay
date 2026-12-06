import { createDemoMailClient } from '@relay/client/demo';
import type { ThreadSummary } from '@relay/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { findRowFor, rowFor } from '../../../test/support/inbox-driver';
import {
  changeSystemReducedMotion,
  pause,
  toastMotionOf,
} from '../../../test/support/reduced-motion-driver';
import { renderApp } from '../../../test/support/render-app';
import { dismissSheet, rowOffsetOf, swipeRow } from '../../../test/support/swipe-driver';

const ONE_FRAME_MS = 20;

const renderInbox = async (): Promise<ThreadSummary | undefined> => {
  const client = createDemoMailClient();
  const [thread] = (await client.listThreads({ view: 'inbox', limit: 200 })).items;
  expect(thread).toBeDefined();
  await renderApp(client);
  if (thread !== undefined) {
    await findRowFor(thread.subject);
  }
  return thread;
};

const swipeToReminderAndBack = async (thread: ThreadSummary): Promise<void> => {
  await swipeRow(thread.id, { translationX: -300 });
  await screen.findByRole('header', { name: 'Pripomenúť' });
  expect(rowOffsetOf(thread.id)).toBeLessThan(0);
  await dismissSheet('Pripomenúť');
  await waitFor(() => {
    expect(screen.queryByRole('header', { name: 'Pripomenúť' })).toBeNull();
  });
};

const markDone = async (thread: ThreadSummary): Promise<void> => {
  await fireEvent(rowFor(thread.subject), 'accessibilityAction', {
    nativeEvent: { actionName: 'done' },
  });
};

describe('reduce motion', () => {
  it('turns animations off with reduce motion', async () => {
    const thread = await renderInbox();
    if (thread === undefined) {
      return;
    }
    await changeSystemReducedMotion(true);

    await swipeToReminderAndBack(thread);
    await pause(ONE_FRAME_MS);

    expect(rowOffsetOf(thread.id)).toBe(0);
    await markDone(thread);
    expect(await toastMotionOf('Hotovo')).toEqual({ entering: undefined, exiting: undefined });
  });

  it('animates the swipe and the toast without reduce motion', async () => {
    const thread = await renderInbox();
    if (thread === undefined) {
      return;
    }
    await changeSystemReducedMotion(false);

    await swipeToReminderAndBack(thread);
    await pause(ONE_FRAME_MS);

    expect(rowOffsetOf(thread.id)).toBeLessThan(0);
    await waitFor(() => {
      expect(rowOffsetOf(thread.id)).toBe(0);
    });
    await markDone(thread);
    const motion = await toastMotionOf('Hotovo');
    expect(motion.entering).toBeDefined();
    expect(motion.exiting).toBeDefined();
  });
});
