import type { MailClient } from '@relay/client';
import { demoIds, type DemoState } from '@relay/client/demo';
import type { TaskState, ThreadId, ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { currentRouteName } from '../../../../test/support/composer-driver';
import { demoClientWith } from '../../../../test/support/demo-threads';
import { renderApp, testServices } from '../../../../test/support/render-app';
import {
  addSecondTask,
  checkFor,
  findTaskRowFor,
  inTaskOrder,
  listTaskThreads,
  openTasksTab,
  queryTaskRowFor,
  SECOND_TASK,
  taskRowFor,
  taskStates,
  taskThread,
  TWO_TASK_THREAD,
} from '../../../../test/support/tasks-driver';
import {
  barButton,
  makeOwnOnly,
  offeredActions,
} from '../../../../test/support/thread-actions-driver';
import { findToastAction, toastAction } from '../../../../test/support/toast-driver';
import { rootNavigation } from '../../../navigation/root-navigation';

const NOT_FOUND = 'Mail alebo účet sa už nenašiel.';
const CHATA_SUBJECT = 'Chata v Terchovej tento víkend';
const CHATA = demoIds.thread('os-chata');

const allDone = (states: Readonly<Record<string, TaskState>>): Record<string, TaskState> =>
  Object.fromEntries(Object.keys(states).map((id) => [id, 'done']));

const storedThread = async (client: MailClient, threadId: ThreadId): Promise<ThreadSummary> =>
  (await client.getThread(threadId)).thread;

const openTasks = async (client: MailClient, thread: ThreadSummary): Promise<void> => {
  await renderApp(client);
  await openTasksTab();
  await findTaskRowFor(thread);
};

describe('task completion', () => {
  it('completes every open task and undoes everything', async () => {
    const client = demoClientWith(addSecondTask);
    const thread = await taskThread(client, TWO_TASK_THREAD);
    const states = await taskStates(client, TWO_TASK_THREAD);
    expect(Object.values(states).sort()).toEqual(['open', 'waiting']);
    expect(thread).toMatchObject({ state: 'inbox', unread: true });
    await openTasks(client, thread);

    await fireEvent.press(checkFor(thread));

    expect(queryTaskRowFor(thread)).toBeNull();
    expect(screen.getByText('Hotovo')).toBeTruthy();
    await waitFor(async () => {
      expect(await taskStates(client, TWO_TASK_THREAD)).toEqual(allDone(states));
    });
    await waitFor(async () => {
      expect((await storedThread(client, TWO_TASK_THREAD)).state).toBe('done');
    });
    expect(queryTaskRowFor(thread)).toBeNull();

    await fireEvent.press(toastAction('Späť'));

    await waitFor(async () => {
      expect(await taskStates(client, TWO_TASK_THREAD)).toEqual(states);
    });
    await waitFor(async () => {
      expect(await storedThread(client, TWO_TASK_THREAD)).toMatchObject({
        state: 'inbox',
        unread: true,
      });
    });
    expect(await findTaskRowFor(thread)).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByText('Hotovo')).toBeNull();
    });
  });

  it('rolls back the completed task when another update fails', async () => {
    const captured: { state?: DemoState } = {};
    const gate = { open: (): void => undefined };
    const held = new Promise<void>((resolve) => {
      gate.open = resolve;
    });
    const removeSecondTask = (): Promise<void> => {
      const { state } = captured;
      expect(state).toBeDefined();
      if (state !== undefined) {
        state.tasks = state.tasks.filter(({ id }) => id !== SECOND_TASK);
      }
      return held;
    };
    const client = demoClientWith(
      (state) => {
        addSecondTask(state);
        captured.state = state;
      },
      { taskWrites: { hold: removeSecondTask } },
    );
    const thread = await taskThread(client, TWO_TASK_THREAD);
    const states = await taskStates(client, TWO_TASK_THREAD);
    expect(Object.keys(states)).toContain(SECOND_TASK);
    const remaining = Object.fromEntries(
      Object.entries(states).filter(([id]) => id !== SECOND_TASK),
    );
    expect(Object.values(remaining)).toEqual(['waiting']);
    await openTasks(client, thread);

    await fireEvent.press(checkFor(thread));

    expect(queryTaskRowFor(thread)).toBeNull();
    await act(() => {
      gate.open();
    });
    expect(await screen.findByText(NOT_FOUND)).toBeTruthy();
    await waitFor(async () => {
      expect(await taskStates(client, TWO_TASK_THREAD)).toEqual(remaining);
    });
    expect(await storedThread(client, TWO_TASK_THREAD)).toMatchObject({
      state: 'inbox',
      unread: true,
    });
    expect(await findTaskRowFor(thread)).toBeTruthy();
    expect(screen.queryByText('Hotovo')).toBeNull();
  });

  it('completes the tasks with the VoiceOver action of the row', async () => {
    const client = demoClientWith();
    const thread = await taskThread(client, CHATA);
    await openTasks(client, thread);
    expect(taskRowFor(thread).props.accessibilityActions).toEqual([
      { name: 'complete', label: 'Dokončiť úlohy' },
    ]);

    await fireEvent(taskRowFor(thread), 'accessibilityAction', {
      nativeEvent: { actionName: 'complete' },
    });

    expect(queryTaskRowFor(thread)).toBeNull();
    expect(await findToastAction('Späť')).toBeTruthy();
    await waitFor(async () => {
      expect(Object.values(await taskStates(client, CHATA))).toEqual(['done']);
    });
    expect(currentRouteName()).toBe('Tasks');
  });

  it('starts once on a double tap', async () => {
    const writes: string[] = [];
    const gate = { open: (): void => undefined };
    const held = new Promise<void>((resolve) => {
      gate.open = resolve;
    });
    const clock = { at: Date.now() };
    const client = demoClientWith(undefined, {
      taskWrites: {
        hold: () => {
          writes.push('write');
          return held;
        },
      },
    });
    const [first, next] = inTaskOrder(await listTaskThreads(client));
    expect(first).toBeDefined();
    expect(next).toBeDefined();
    if (first === undefined || next === undefined) {
      return;
    }
    const nextStates = await taskStates(client, next.id);
    await renderApp(client, testServices(client, { now: () => new Date(clock.at) }));
    await openTasksTab();
    await findTaskRowFor(first);
    const check = checkFor(first);

    await fireEvent.press(check);
    await fireEvent.press(check);
    await fireEvent.press(checkFor(next));

    await waitFor(() => {
      expect(writes).toHaveLength(1);
    });
    expect(queryTaskRowFor(first)).toBeNull();
    expect(taskRowFor(next)).toBeTruthy();
    gate.open();
    await waitFor(async () => {
      expect((await storedThread(client, first.id)).state).toBe('done');
    });
    expect(writes).toHaveLength(1);
    expect(await taskStates(client, next.id)).toEqual(nextStates);
    expect(screen.getAllByText('Hotovo')).toHaveLength(1);

    clock.at += 350;
    await fireEvent.press(checkFor(next));

    await waitFor(() => {
      expect(queryTaskRowFor(next)).toBeNull();
    });
  });

  it.each([
    [
      'an inbox thread',
      ['Hotovo', 'Pripomenúť', 'Do koša', 'Odpovedať'],
      (_state: DemoState) => undefined,
    ],
    [
      'a thread of own messages',
      ['Hotovo', 'Odpovedať'],
      (state: DemoState) => {
        makeOwnOnly(state, CHATA_SUBJECT);
      },
    ],
  ])(
    'completes the tasks with Hotovo from a thread opened in Úlohy: %s',
    async (_name, offered, edit) => {
      const client = demoClientWith(edit);
      const thread = await taskThread(client, CHATA);
      const states = await taskStates(client, CHATA);
      expect(Object.values(states)).toEqual(['open']);
      await openTasks(client, thread);

      await fireEvent.press(taskRowFor(thread));
      await screen.findByRole('header', { name: CHATA_SUBJECT });

      expect(rootNavigation.getCurrentRoute()?.params).toEqual({
        threadId: CHATA,
        origin: 'tasks',
      });
      await waitFor(() => {
        expect(offeredActions()).toEqual(offered);
      });

      const done = barButton('Hotovo');
      expect(done).not.toBeNull();
      if (done === null) {
        return;
      }
      await fireEvent.press(done);

      await waitFor(() => {
        expect(currentRouteName()).toBe('Tasks');
      });
      expect(queryTaskRowFor(thread)).toBeNull();
      expect(await findToastAction('Späť')).toBeTruthy();
      await waitFor(async () => {
        expect(await taskStates(client, CHATA)).toEqual(allDone(states));
      });
      await waitFor(async () => {
        expect((await storedThread(client, CHATA)).state).toBe('done');
      });
    },
  );
});
