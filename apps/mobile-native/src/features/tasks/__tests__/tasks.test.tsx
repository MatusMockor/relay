import { createDemoMailClient, demoIds, type DemoState } from '@relay/client/demo';
import type { ThreadListParams } from '@relay/client';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { z } from 'zod';
import { demoClientWith } from '../../../../test/support/demo-threads';
import { chooseAccount, reachListEnd } from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';
import {
  addSecondTask,
  addTaskThreads,
  inTaskOrder,
  listedTaskThreads,
  listTaskThreads,
  openTasksTab,
  sectionHeadings,
  shownTaskThreadIds,
  taskRowLabels,
  TWO_TASK_THREAD,
} from '../../../../test/support/tasks-driver';

const LOADING = 'Načítavam úlohy...';
const FAILED = 'Úlohy sa nepodarilo načítať';
const URGENT_THREAD = demoIds.thread('c-cms217');
const TAB_TITLES: readonly string[] = ['Pošta', 'Úlohy', 'Hľadať'];

const finishUrgentTask = (state: DemoState): void => {
  state.tasks = state.tasks.map((task) =>
    task.threadId === URGENT_THREAD ? { ...task, state: 'done' } : task,
  );
};

interface FailingTasks {
  readonly gate: (params: ThreadListParams) => Promise<void> | undefined;
  readonly fail: () => void;
  readonly heal: () => void;
}

const failingTasks = (): FailingTasks => {
  const state = { healed: false, fail: (): void => undefined };
  const failed = new Promise<void>((_resolve, reject) => {
    state.fail = () => {
      reject(new Error('Jadro aplikácie nebeží.'));
    };
  });
  return {
    gate: (params) => (params.view !== 'tasks' || state.healed ? undefined : failed),
    fail: () => {
      state.fail();
    },
    heal: () => {
      state.healed = true;
    },
  };
};

describe('tasks', () => {
  it('shows Úlohy between Pošta and Hľadať', async () => {
    await renderApp(createDemoMailClient());
    await screen.findByRole('button', { name: 'Úlohy' });

    const tabs = screen
      .getAllByRole('button')
      .map((button) => z.string().catch('').parse(button.props.accessibilityLabel))
      .filter((label) => TAB_TITLES.includes(label));

    expect(tabs).toEqual(TAB_TITLES);
  });

  it('shows one row per thread in desktop order', async () => {
    const client = demoClientWith(addSecondTask);
    const listed = await listTaskThreads(client);
    expect((await client.listTasks({ threadId: TWO_TASK_THREAD })).items).toHaveLength(2);
    const expected = inTaskOrder(listed);
    const byTime = [...listed].sort(
      (left, right) => Date.parse(right.lastMessageAt) - Date.parse(left.lastMessageAt),
    );
    expect(expected.map(({ id }) => id)).not.toEqual(byTime.map(({ id }) => id));
    await renderApp(client);

    await openTasksTab();

    await waitFor(() => {
      expect(shownTaskThreadIds(listed)).toEqual(expected.map(({ id }) => id));
    });
    expect(taskRowLabels()).toHaveLength(listed.length);
  });

  it('shows no heading for a priority without threads', async () => {
    await renderApp(demoClientWith(finishUrgentTask));

    await openTasksTab();

    await waitFor(() => {
      expect(sectionHeadings()).toEqual([
        'Vysoká, 2 konverzácie',
        'Stredná, 1 konverzácia',
        'Nízka, 1 konverzácia',
        'Bez priority, 1 konverzácia',
      ]);
    });
  });

  it('reads the section heading with its count', async () => {
    await renderApp(
      demoClientWith((state) => {
        addTaskThreads(state, 4);
      }),
    );

    await openTasksTab();

    await waitFor(() => {
      expect(sectionHeadings()).toEqual([
        'Urgentné, 1 konverzácia',
        'Vysoká, 2 konverzácie',
        'Stredná, 1 konverzácia',
        'Nízka, 1 konverzácia',
        'Bez priority, 5 konverzácií',
      ]);
    });
    expect(screen.getByRole('header', { name: 'Moje úlohy' })).toBeTruthy();
  });

  it('follows the selected account', async () => {
    const client = createDemoMailClient();
    const listed = await listTaskThreads(client);
    const efabrica = listed.filter(({ accountId }) => accountId === demoIds.account('efa'));
    expect(efabrica.length).toBeGreaterThan(1);
    expect(efabrica.length).toBeLessThan(listed.length);
    await renderApp(client);
    await openTasksTab();
    await waitFor(() => {
      expect(taskRowLabels()).toHaveLength(listed.length);
    });
    expect(taskRowLabels().every((label) => label.includes(', účet '))).toBe(true);

    await chooseAccount('Všetky účty', 'eFabrica');

    await waitFor(() => {
      expect(shownTaskThreadIds(listed)).toEqual(inTaskOrder(efabrica).map(({ id }) => id));
    });
    expect(taskRowLabels().some((label) => label.includes(', účet '))).toBe(false);
  });

  it('loads the next page at the end of the list', async () => {
    const client = demoClientWith((state) => {
      addTaskThreads(state, 205);
    });
    const total = (await listTaskThreads(client)).length;
    expect(total).toBeGreaterThan(200);
    await renderApp(client);
    await openTasksTab();
    await waitFor(() => {
      expect(listedTaskThreads()).toBe(200);
    });

    await act(() => {
      reachListEnd();
    });

    await waitFor(() => {
      expect(listedTaskThreads()).toBe(total);
    });
  });

  it('shows the loading state, then an error with a retry', async () => {
    const tasks = failingTasks();
    await renderApp(createDemoMailClient({ threadList: { gate: tasks.gate } }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Úlohy' }));

    expect(await screen.findByText(LOADING)).toBeTruthy();
    expect(screen.queryAllByTestId('task-row')).toHaveLength(0);

    await act(() => {
      tasks.fail();
    });

    expect(await screen.findByText(FAILED)).toBeTruthy();
    tasks.heal();
    await fireEvent.press(screen.getByRole('button', { name: 'Skúsiť znova' }));

    await waitFor(() => {
      expect(screen.queryAllByTestId('task-row').length).toBeGreaterThan(0);
    });
    expect(screen.queryByText(FAILED)).toBeNull();
  });
});
