import {
  DELETE_FOREVER_MESSAGE,
  DELETE_FOREVER_PROGRESS,
  DELETE_FOREVER_TITLE,
  DELETED_FOREVER,
} from '@relay/client/mobile';
import { createDemoMailClient } from '@relay/client/demo';
import { DELETION_COPY } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  currentRouteName,
  pressAlertButton,
  spyOnAlert,
} from '../../../../test/support/composer-driver';
import {
  deleteForeverButton,
  holdingDeletes,
  openHeldThread,
  restoringFirst,
  SPAM_SUBJECT,
  TRASHED_SUBJECT,
  trashedThreadId,
} from '../../../../test/support/delete-forever-driver';
import { queryRowFor } from '../../../../test/support/inbox-driver';
import { offeredActions } from '../../../../test/support/thread-actions-driver';

const confirmDeletion = async (alert: ReturnType<typeof spyOnAlert>): Promise<void> => {
  await fireEvent.press(deleteForeverButton());
  await pressAlertButton(alert, 'Vymazať natrvalo');
};

describe('Vymazať natrvalo in the thread action bar', () => {
  it.each([
    ['Kôš', TRASHED_SUBJECT],
    ['Spam', SPAM_SUBJECT],
  ] as const)(
    'is the only action in %s and warns that it cannot be undone',
    async (folder, subject) => {
      await openHeldThread(createDemoMailClient(), folder, subject);

      const button = deleteForeverButton();

      expect(offeredActions()).toEqual([]);
      expect(button).toBeEnabled();
      expect(button.props.accessibilityHint).toBe('Nedá sa vrátiť späť.');
    },
  );

  it('asks first and changes nothing on Zrušiť', async () => {
    const alert = spyOnAlert();
    const client = createDemoMailClient();
    await openHeldThread(client, 'Kôš', TRASHED_SUBJECT);

    await fireEvent.press(deleteForeverButton());

    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0]?.[0]).toBe(DELETE_FOREVER_TITLE);
    expect(alert.mock.calls[0]?.[1]).toBe(DELETE_FOREVER_MESSAGE);
    expect(alert.mock.calls[0]?.[2]?.map(({ text, style }) => [text, style])).toEqual([
      ['Zrušiť', 'cancel'],
      ['Vymazať natrvalo', 'destructive'],
    ]);
    await pressAlertButton(alert, 'Zrušiť');
    expect(currentRouteName()).toBe('Thread');
    expect(deleteForeverButton()).toBeEnabled();
    expect((await client.listThreads({ view: 'trash' })).items).toHaveLength(1);
    expect(screen.queryByText('Mažem natrvalo...')).toBeNull();
  });

  it('deletes the thread after the confirmation and returns to Kôš without it', async () => {
    const alert = spyOnAlert();
    const client = createDemoMailClient();
    const held = holdingDeletes(client);
    await openHeldThread(held.client, 'Kôš', TRASHED_SUBJECT);

    await confirmDeletion(alert);

    await waitFor(() => {
      expect(currentRouteName()).toBe('Mail');
    });
    expect(await screen.findByText(DELETE_FOREVER_PROGRESS)).toBeTruthy();
    await act(held.release);
    expect(await screen.findByText(DELETED_FOREVER)).toBeTruthy();
    expect(screen.queryByText(DELETE_FOREVER_PROGRESS)).toBeNull();
    await waitFor(() => {
      expect(queryRowFor(TRASHED_SUBJECT)).toBeNull();
    });
    expect((await client.listThreads({ view: 'trash' })).items).toEqual([]);
    expect(screen.queryByRole('button', { name: /Späť$/ })).toBeNull();
  });

  it('keeps the row and shows the reason when the server refuses', async () => {
    const alert = spyOnAlert();
    const client = restoringFirst(createDemoMailClient());
    const threadId = await trashedThreadId(client);
    await openHeldThread(client, 'Kôš', TRASHED_SUBJECT);

    await confirmDeletion(alert);

    expect(await screen.findByText(DELETION_COPY.notHeld)).toBeTruthy();
    expect(screen.queryByText(DELETED_FOREVER)).toBeNull();
    expect(screen.queryByText(DELETE_FOREVER_PROGRESS)).toBeNull();
    expect(threadId).not.toBeNull();
    const restored = threadId === null ? null : await client.getThread(threadId);
    expect(restored?.thread.state).not.toBe('trash');
  });
});
