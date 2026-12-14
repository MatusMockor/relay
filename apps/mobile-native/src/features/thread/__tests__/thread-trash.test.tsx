import { createDemoMailClient } from '@relay/client/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { palette } from '../../../theme/palette';
import { currentRouteName, stackRouteNames } from '../../../../test/support/composer-driver';
import {
  LONG_THREAD_SUBJECT,
  NEWSLETTER_SUBJECT,
  threadIdOf,
} from '../../../../test/support/demo-threads';
import { findRowFor, queryRowFor } from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';
import {
  barButton,
  countingActions,
  openThreadFromList,
  pushThread,
} from '../../../../test/support/thread-actions-driver';
import { toastAction } from '../../../../test/support/toast-driver';

const TRASHED = 'Presunuté do koša';

describe('Do koša in the thread action bar', () => {
  it('is an enabled button labelled for VoiceOver', async () => {
    await openThreadFromList(createDemoMailClient(), NEWSLETTER_SUBJECT);

    const trash = screen.getByRole('button', { name: 'Do koša' });

    expect(trash).toBeEnabled();
    expect(trash.props.accessibilityState).toEqual({ disabled: false });
  });

  it('shows the short title Kôš in the destructive colour', async () => {
    await openThreadFromList(createDemoMailClient(), NEWSLETTER_SUBJECT);

    const title = within(screen.getByRole('button', { name: 'Do koša' })).getByText('Kôš');

    expect(title).toHaveStyle({ color: palette.bad });
  });

  it('moves the thread to Trash, returns to the list and restores it on Späť', async () => {
    const client = createDemoMailClient();
    const threadId = await threadIdOf(client, NEWSLETTER_SUBJECT);
    expect(threadId).not.toBeNull();
    if (threadId === null) {
      return;
    }
    await openThreadFromList(client, NEWSLETTER_SUBJECT);

    await fireEvent.press(screen.getByRole('button', { name: 'Do koša' }));

    await waitFor(() => {
      expect(currentRouteName()).toBe('Mail');
    });
    expect(await screen.findByText(TRASHED)).toBeTruthy();
    await waitFor(() => {
      expect(queryRowFor(NEWSLETTER_SUBJECT)).toBeNull();
    });
    expect((await client.getThread(threadId)).thread.state).toBe('trash');

    await fireEvent.press(toastAction('Späť'));

    expect(await findRowFor(NEWSLETTER_SUBJECT)).toBeTruthy();
    const restored = (await client.getThread(threadId)).thread;
    expect(restored.state).toBe('inbox');
    expect(restored.unread).toBe(false);
  });

  it('moves a done thread to Trash', async () => {
    const client = createDemoMailClient();
    const threadId = await threadIdOf(client, LONG_THREAD_SUBJECT);
    expect(threadId).not.toBeNull();
    if (threadId === null) {
      return;
    }
    await client.applyThreadAction(threadId, { type: 'done' });
    await renderApp(client);
    await screen.findByRole('button', { name: 'Nový mail' });
    await pushThread(threadId, LONG_THREAD_SUBJECT);

    await fireEvent.press(screen.getByRole('button', { name: 'Do koša' }));

    expect(await screen.findByText(TRASHED)).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Main']);
    await waitFor(async () => {
      expect((await client.getThread(threadId)).thread.state).toBe('trash');
    });

    await fireEvent.press(toastAction('Späť'));

    await waitFor(async () => {
      expect((await client.getThread(threadId)).thread.state).toBe('done');
    });
  });

  it('trashes once on a double tap', async () => {
    const counted = countingActions(createDemoMailClient());
    await openThreadFromList(counted.client, NEWSLETTER_SUBJECT);

    const trash = barButton('Do koša');
    expect(trash).not.toBeNull();
    if (trash === null) {
      return;
    }
    await fireEvent.press(trash);
    await fireEvent.press(trash);

    await waitFor(() => {
      expect(stackRouteNames()).toEqual(['Main']);
    });
    expect(await screen.findByText(TRASHED)).toBeTruthy();
    expect(counted.applied('trash')).toBe(1);
  });
});
