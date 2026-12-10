import type { MailClient } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import type { ThreadId, ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { demoClientWith } from '../../../../test/support/demo-threads';
import { renderApp } from '../../../../test/support/render-app';
import {
  checkFor,
  findTaskRowFor,
  inTaskOrder,
  listTaskThreads,
  openTasksTab,
  queryTaskRowFor,
  taskRowFor,
  taskStates,
  taskThread,
} from '../../../../test/support/tasks-driver';
import {
  barButton,
  offeredActions,
  pushThread,
} from '../../../../test/support/thread-actions-driver';
import { findToastAction } from '../../../../test/support/toast-driver';
import { appToasts } from '../../../ui/toasts';

const CHATA_SUBJECT = 'Chata v Terchovej tento víkend';
const CHATA = demoIds.thread('os-chata');
const RETURNED = 'Vrátené do Doručenej pošty';
const RETURN = 'Vrátiť do Doručenej pošty';

const storedThread = async (client: MailClient, threadId: ThreadId): Promise<ThreadSummary> =>
  (await client.getThread(threadId)).thread;

const settle = (): Promise<void> =>
  act(
    () =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, 20);
      }),
  );

describe('task rows after a completion', () => {
  it('keeps the other rows without rendering them again', async () => {
    const client = demoClientWith(undefined, {
      taskWrites: { hold: () => new Promise<void>(() => undefined) },
    });
    const [first, next] = inTaskOrder(await listTaskThreads(client));
    expect(first).toBeDefined();
    expect(next).toBeDefined();
    if (first === undefined || next === undefined) {
      return;
    }
    await renderApp(client);
    await openTasksTab();
    await findTaskRowFor(next);
    const rendered = taskRowFor(next).props;

    await fireEvent.press(checkFor(first));

    expect(queryTaskRowFor(first)).toBeNull();
    expect(taskRowFor(next).props === rendered).toBe(true);
  });

  it('keeps a newer action on the thread after the completion', async () => {
    const client = demoClientWith();
    const thread = await taskThread(client, CHATA);
    await renderApp(client);
    await openTasksTab();
    await findTaskRowFor(thread);

    await fireEvent.press(checkFor(thread));
    expect(await findToastAction('Späť')).toBeTruthy();
    await waitFor(async () => {
      expect((await storedThread(client, CHATA)).state).toBe('done');
    });
    expect(Object.values(await taskStates(client, CHATA))).toEqual(['done']);
    const olderCard = appToasts.toasts().find(({ key }) => key === CHATA)?.id;
    expect(olderCard).toBeDefined();
    if (olderCard === undefined) {
      return;
    }

    await pushThread(CHATA, CHATA_SUBJECT);
    await waitFor(() => {
      expect(offeredActions()).toEqual([RETURN, 'Do koša', 'Odpovedať']);
    });
    const returnButton = barButton(RETURN);
    expect(returnButton).not.toBeNull();
    if (returnButton === null) {
      return;
    }
    await fireEvent.press(returnButton);

    expect(await screen.findByText(RETURNED)).toBeTruthy();
    expect(screen.queryByRole('button', { name: `Hotovo, ${CHATA_SUBJECT}, Späť` })).toBeNull();
    await waitFor(async () => {
      expect((await storedThread(client, CHATA)).state).toBe('inbox');
    });

    await act(() => {
      appToasts.runAction(olderCard);
    });
    await settle();

    expect((await storedThread(client, CHATA)).state).toBe('inbox');
    expect(Object.values(await taskStates(client, CHATA))).toEqual(['done']);
    expect(screen.getByText(RETURNED)).toBeTruthy();
    expect(queryTaskRowFor(thread)).toBeNull();
  });
});
