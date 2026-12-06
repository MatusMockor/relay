import type { MailClient } from '@relay/client';
import type { DemoState } from '@relay/client/demo';
import type { Task, ThreadId } from '@relay/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { currentRouteName } from '../../../../test/support/composer-driver';
import {
  demoClientWith,
  NEWSLETTER_SUBJECT,
  threadIdOf,
} from '../../../../test/support/demo-threads';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';

const SHEET_TITLE = 'Pridať úlohu';

const manualTasksOf = async (client: MailClient, threadId: ThreadId): Promise<Task[]> => {
  const { items } = await client.listTasks({ threadId });
  return items.filter((task) => task.source === 'manual');
};

const openAddTask = async (client: MailClient): Promise<ThreadId | null> => {
  const threadId = await threadIdOf(client, NEWSLETTER_SUBJECT);
  expect(threadId).not.toBeNull();
  await renderApp(client);
  await fireEvent.press(await findRowFor(NEWSLETTER_SUBJECT));
  await screen.findByRole('header', { name: NEWSLETTER_SUBJECT });
  await fireEvent.press(await screen.findByRole('button', { name: SHEET_TITLE }));
  await screen.findByRole('header', { name: SHEET_TITLE });
  return threadId;
};

const titleField = () => screen.getByLabelText('Názov');

const undoActions = () => screen.queryAllByRole('button', { name: /, Späť$/ });

describe('AddTaskScreen', () => {
  it('adds a task titled by the subject by default', async () => {
    const client = demoClientWith();
    const threadId = await openAddTask(client);
    if (threadId === null) {
      return;
    }
    expect(titleField().props.placeholder).toBe(NEWSLETTER_SUBJECT);
    expect(screen.getByRole('button', { name: 'Bez priority' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Vysoká' })).not.toBeSelected();

    await fireEvent.press(screen.getByRole('button', { name: 'Pridať' }));

    expect(await screen.findByText('Úloha pridaná')).toBeTruthy();
    expect(undoActions()).toEqual([]);
    expect(screen.queryByRole('header', { name: SHEET_TITLE })).toBeNull();
    expect(currentRouteName()).toBe('Thread');
    expect(await manualTasksOf(client, threadId)).toEqual([
      expect.objectContaining({ title: NEWSLETTER_SUBJECT, state: 'open', priority: 'none' }),
    ]);
  });

  it('uses the typed title and the chosen priority', async () => {
    const client = demoClientWith();
    const threadId = await openAddTask(client);
    if (threadId === null) {
      return;
    }

    await fireEvent.changeText(titleField(), '  Zavolať klientovi  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Vysoká' }));
    expect(screen.getByRole('button', { name: 'Vysoká' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Bez priority' })).not.toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: 'Pridať' }));

    expect(await screen.findByText('Úloha pridaná')).toBeTruthy();
    expect(await manualTasksOf(client, threadId)).toEqual([
      expect.objectContaining({ title: 'Zavolať klientovi', state: 'open', priority: 'high' }),
    ]);
  });

  it('keeps the input and shows the error when saving fails', async () => {
    const states: DemoState[] = [];
    const client = demoClientWith((state) => {
      states.push(state);
    });
    const threadId = await openAddTask(client);
    if (threadId === null) {
      return;
    }
    await fireEvent.changeText(titleField(), 'Zavolať klientovi');
    await fireEvent.press(screen.getByRole('button', { name: 'Urgentná' }));
    states.forEach((state) => {
      state.threads.delete(threadId);
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Pridať' }));

    expect(await screen.findByText('Konverzácia neexistuje')).toBeTruthy();
    expect(screen.getByRole('header', { name: SHEET_TITLE })).toBeTruthy();
    expect(titleField().props.value).toBe('Zavolať klientovi');
    expect(screen.getByRole('button', { name: 'Urgentná' })).toBeSelected();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Pridať' })).toBeEnabled();
    });
    expect(screen.queryByText('Úloha pridaná')).toBeNull();
    const manual = states
      .flatMap((state) => state.tasks)
      .filter((task) => task.source === 'manual' && task.threadId === threadId);
    expect(manual).toEqual([]);
  });
});
