import { compareTaskRows, type MailClient } from '@relay/client';
import { buildDemoState, demoIds, type DemoState } from '@relay/client/demo';
import {
  DEFAULT_TASK_PRIORITY,
  type Task,
  type TaskId,
  type TaskState,
  type ThreadId,
  type ThreadSummary,
} from '@relay/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';
import { type ActionClient, type ActionClientOptions, actionClient } from './action-client';
import { toastText } from './composer';
import { subjectOf, subjectsOf } from './mail-list';
import { renderMobile, type TestDependencies } from './render-mobile';
import { UNDO } from './toasts';

export const TASKS = { view: 'tasks' } as const;
export const UNREAD_TASK = demoIds.thread('c-web482');
export const EMPTY_TASKS = 'Žiadne úlohy.';

export interface TaskUpdate {
  readonly taskId: TaskId;
  readonly state: TaskState | undefined;
}

export interface TaskClient extends ActionClient {
  readonly updates: TaskUpdate[];
  readonly log: string[];
}

export interface TaskClientOptions extends ActionClientOptions {
  readonly onUpdate?: (update: TaskUpdate, index: number) => Promise<void>;
}

export interface TasksOptions extends TaskClientOptions {
  readonly wrap?: (client: MailClient) => MailClient;
  readonly dependencies?: Partial<TestDependencies>;
}

export const twoTaskState = (now = new Date()): DemoState => {
  const state = buildDemoState(now);
  const task = state.tasks.find(({ threadId }) => threadId === UNREAD_TASK);
  expect(task?.state).toBe('waiting');
  expect(state.threads.get(UNREAD_TASK)?.summary.unread).toBe(true);
  const second: Task = {
    ...(task as Task),
    id: demoIds.task('second'),
    title: 'Druhá úloha vlákna',
    state: 'open',
    priority: 'low',
  };
  return { ...state, tasks: [...state.tasks, second] };
};

export const taskClient = ({
  state = twoTaskState(),
  onUpdate = () => Promise.resolve(),
  ...options
}: TaskClientOptions = {}): TaskClient => {
  const recorded = actionClient({ ...options, state });
  const updates: TaskUpdate[] = [];
  const log: string[] = [];
  return {
    ...recorded,
    updates,
    log,
    client: {
      ...recorded.client,
      applyThreadAction: async (threadId, action) => {
        const thread = await recorded.client.applyThreadAction(threadId, action);
        log.push(action.type);
        return thread;
      },
      updateTask: async (taskId, patch) => {
        const update = { taskId, state: patch.state };
        updates.push(update);
        log.push(`task ${patch.state ?? ''}`);
        await onUpdate(update, updates.length);
        return recorded.base.updateTask(taskId, patch);
      },
    },
  };
};

const positionOf = ({ id, activeTask, lastMessageAt }: ThreadSummary) => ({
  key: id,
  priority: activeTask?.priority ?? DEFAULT_TASK_PRIORITY,
  lastMessageTime: Date.parse(lastMessageAt),
});

export const inTaskOrder = (threads: readonly ThreadSummary[]): ThreadSummary[] =>
  [...threads].sort((left, right) => compareTaskRows(positionOf(left), positionOf(right)));

export const listTaskThreads = async (
  client: Pick<MailClient, 'listThreads'>,
): Promise<ThreadSummary[]> => inTaskOrder((await client.listThreads(TASKS)).items);

export const taskStates = async (
  client: Pick<MailClient, 'listTasks'>,
  threadId: ThreadId = UNREAD_TASK,
): Promise<Record<string, TaskState>> => {
  const { items } = await client.listTasks({ threadId });
  expect(items.length).toBeGreaterThan(0);
  return Object.fromEntries(items.map(({ id, state }) => [id, state]));
};

export const allDone = (states: Readonly<Record<string, TaskState>>): Record<string, TaskState> =>
  Object.fromEntries(Object.keys(states).map((id) => [id, 'done' as const]));

export const panel = (): HTMLElement => screen.getByRole('tabpanel', { name: 'Úlohy' });

export const taskRows = (): HTMLElement[] => [
  ...panel().querySelectorAll<HTMLElement>('li .m-row'),
];

export const taskSubjects = (): string[] =>
  taskRows().map((row) => row.querySelector('.m-row-subject')?.textContent ?? '');

export const groupTitles = (): (string | null)[] =>
  within(panel())
    .queryAllByRole('heading', { level: 2 })
    .map((heading) => heading.getAttribute('aria-label'));

export const expectTaskRows = async (threads: readonly ThreadSummary[]): Promise<void> => {
  expect(new Set(subjectsOf(threads)).size).toBe(threads.length);
  await waitFor(() => {
    expect(taskSubjects()).toEqual(subjectsOf(threads));
  });
};

export const taskRow = (thread: ThreadSummary | undefined): HTMLElement => {
  expect(thread).toBeDefined();
  const row = taskRows().find(
    (item) =>
      item.querySelector('.m-row-subject')?.textContent === subjectOf(thread as ThreadSummary),
  );
  expect(row).toBeDefined();
  return row ?? document.body;
};

export const checkOf = (thread: ThreadSummary | undefined): HTMLButtonElement => {
  const check = taskRow(thread).parentElement?.querySelector<HTMLButtonElement>('.m-task-check');
  expect(check).toBeInstanceOf(HTMLButtonElement);
  return check ?? document.createElement('button');
};

export const check = (thread: ThreadSummary | undefined): void => {
  fireEvent.click(checkOf(thread), { detail: 0 });
};

export const openMail = (): void => {
  fireEvent.click(screen.getByRole('tab', { name: 'Pošta' }), { detail: 0 });
};

export const openTasks = (): void => {
  fireEvent.click(screen.getByRole('tab', { name: 'Úlohy' }), { detail: 0 });
};

export const without = (
  threads: readonly ThreadSummary[],
  ...removed: readonly (ThreadSummary | undefined)[]
): ThreadSummary[] => threads.filter((thread) => removed.every((item) => item?.id !== thread.id));

export const renderTasks = async ({
  wrap = (client) => client,
  dependencies = {},
  ...options
}: TasksOptions = {}) => {
  const recorded = taskClient(options);
  const items = structuredClone(await listTaskThreads(recorded.base));
  expect(items.length).toBeGreaterThan(3);
  const now = options.now ?? (() => new Date());
  const mobile = renderMobile({ now, ...dependencies, client: wrap(recorded.client) });
  openTasks();
  await expectTaskRows(items);
  const thread = items.find(({ id }) => id === UNREAD_TASK);
  expect(thread?.unread).toBe(true);
  const stored = async (id: ThreadId = UNREAD_TASK): Promise<ThreadSummary> =>
    structuredClone((await recorded.base.getThread(id)).thread);
  return { ...mobile, ...recorded, items, stored, thread: thread as ThreadSummary };
};

export const failingUpdate =
  (failed: (index: number) => boolean, message = 'Úlohu sa nepodarilo vrátiť') =>
  (_update: unknown, index: number): Promise<void> =>
    failed(index) ? Promise.reject(new Error(message)) : Promise.resolve();

export const undoButton = () => screen.queryByRole('button', { name: UNDO });

export const expectToast = async (text: string): Promise<void> => {
  await waitFor(() => {
    expect(toastText()).toBe(text);
  });
};
