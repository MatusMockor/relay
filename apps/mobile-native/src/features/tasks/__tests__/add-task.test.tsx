import type { MailClient } from '@relay/client';
import type { DemoState } from '@relay/client/demo';
import {
  MANUAL_TASK_FALLBACK_TITLE,
  manualTaskTitle,
  type Task,
  type ThreadId,
} from '@relay/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { z } from 'zod';
import { currentRouteName } from '../../../../test/support/composer-driver';
import {
  demoClientWith,
  NEWSLETTER_SUBJECT,
  threadIdOf,
} from '../../../../test/support/demo-threads';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';
import { dismissSheet } from '../../../../test/support/swipe-driver';

const SHEET_TITLE = 'Pridať úlohu';
const NOT_FOUND_COPY = 'Mail alebo účet sa už nenašiel.';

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

const placeholderOf = (): string => z.string().parse(titleField().props.placeholder);

const undoActions = () => screen.queryAllByRole('button', { name: /, Späť$/ });

describe('AddTaskScreen', () => {
  it('adds a task titled by the subject by default', async () => {
    const client = demoClientWith();
    const threadId = await openAddTask(client);
    if (threadId === null) {
      return;
    }
    const placeholder = placeholderOf();
    expect(titleField().props.maxLength).toBe(500);
    expect(screen.getByRole('button', { name: 'Bez priority' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Vysoká' })).not.toBeSelected();

    await fireEvent.press(screen.getByRole('button', { name: 'Pridať' }));

    expect(await screen.findByText('Úloha pridaná')).toBeTruthy();
    expect(undoActions()).toEqual([]);
    expect(screen.queryByRole('header', { name: SHEET_TITLE })).toBeNull();
    expect(currentRouteName()).toBe('Thread');
    expect(await manualTasksOf(client, threadId)).toEqual([
      expect.objectContaining({ title: placeholder, state: 'open', priority: 'none' }),
    ]);
    expect(placeholder).toBe(NEWSLETTER_SUBJECT);
  });

  it('shows the saved title as the placeholder for a Jira thread and an empty subject', async () => {
    const client = demoClientWith((state) => {
      const record = [...state.threads.values()].find(
        (candidate) => candidate.summary.subject === NEWSLETTER_SUBJECT,
      );
      expect(record).toBeDefined();
      if (record === undefined) {
        return;
      }
      record.summary = { ...record.summary, jiraKey: 'ABC-1', subject: '' };
    });
    const threadId = await threadIdOf(client, '');
    expect(threadId).not.toBeNull();
    if (threadId === null) {
      return;
    }
    await renderApp(client);
    await fireEvent.press(await findRowFor('ABC-1'));
    await fireEvent.press(await screen.findByRole('button', { name: SHEET_TITLE }));
    await screen.findByRole('header', { name: SHEET_TITLE });

    const placeholder = placeholderOf();
    await fireEvent.press(screen.getByRole('button', { name: 'Pridať' }));
    await screen.findByText('Úloha pridaná');

    expect(await manualTasksOf(client, threadId)).toEqual([
      expect.objectContaining({ title: placeholder }),
    ]);
    expect(placeholder).toBe(manualTaskTitle([undefined, ''], MANUAL_TASK_FALLBACK_TITLE));
  });

  it('keeps the thread open when the sheet closes during a save', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const client = demoClientWith(undefined, { taskWrites: { hold: () => held } });
    const threadId = await openAddTask(client);
    if (threadId === null) {
      return;
    }

    await fireEvent.press(screen.getByRole('button', { name: 'Pridať' }));
    await dismissSheet(SHEET_TITLE);
    await waitFor(() => {
      expect(screen.queryByRole('header', { name: SHEET_TITLE })).toBeNull();
    });
    expect(currentRouteName()).toBe('Thread');
    release();

    expect(await screen.findByText('Úloha pridaná')).toBeTruthy();
    expect(currentRouteName()).toBe('Thread');
    expect(screen.getByRole('header', { name: NEWSLETTER_SUBJECT })).toBeTruthy();
    expect(await manualTasksOf(client, threadId)).toHaveLength(1);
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

  it('keeps the input and shows the error in Slovak when saving fails', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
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

    announce.mockClear();
    await fireEvent.press(screen.getByRole('button', { name: 'Pridať' }));

    expect(await screen.findByText(NOT_FOUND_COPY)).toBeTruthy();
    expect(screen.queryByText('Konverzácia neexistuje')).toBeNull();
    expect(announce.mock.calls).toContainEqual([NOT_FOUND_COPY]);
    expect(announce.mock.calls).not.toContainEqual(['Konverzácia neexistuje']);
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
