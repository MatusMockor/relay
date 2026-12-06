import { compareTaskRows, type MailClient } from '@relay/client';
import { type DemoState, demoIds } from '@relay/client/demo';
import { subjectWithKeyOf } from '@relay/client/mobile';
import {
  DEFAULT_TASK_PRIORITY,
  type Task,
  type TaskPriority,
  type TaskState,
  type ThreadId,
  type ThreadSummary,
} from '@relay/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { z } from 'zod';
import { addBulkThreads, BULK_SUBJECT } from './search-driver';

type Element = ReturnType<typeof screen.getByText>;

export const TASKS_TITLE = 'Moje úlohy';
export const TWO_TASK_THREAD = demoIds.thread('c-web482');
export const COMPLETE_PREFIX = 'Dokončiť úlohy: ';

const SectionsSchema = z.object({
  data: z.array(z.object({ data: z.array(z.unknown()) })),
});

const LabelSchema = z.string();

export const openTasksTab = async (): Promise<void> => {
  await fireEvent.press(await screen.findByRole('button', { name: 'Úlohy' }));
  await screen.findByRole('header', { name: TASKS_TITLE });
};

export const taskRows = (): Element[] => screen.queryAllByTestId('task-row');

export const taskRowLabels = (): string[] =>
  taskRows().map((row) => LabelSchema.parse(row.props.accessibilityLabel));

export const shownTaskThreadIds = (threads: readonly ThreadSummary[]): (ThreadId | undefined)[] =>
  taskRowLabels().map(
    (label) => threads.find((thread) => label.includes(subjectWithKeyOf(thread)))?.id,
  );

export const taskRowFor = (thread: ThreadSummary): Element => {
  const rows = taskRows().filter((row) =>
    LabelSchema.parse(row.props.accessibilityLabel).includes(subjectWithKeyOf(thread)),
  );
  expect(rows).toHaveLength(1);
  return rows[0] ?? screen.getByTestId('task-row');
};

export const queryTaskRowFor = (thread: ThreadSummary): Element | null =>
  taskRows().find((row) =>
    LabelSchema.parse(row.props.accessibilityLabel).includes(subjectWithKeyOf(thread)),
  ) ?? null;

export const findTaskRowFor = (thread: ThreadSummary): Promise<Element> =>
  waitFor(() => taskRowFor(thread));

export const checkFor = (thread: ThreadSummary): Element =>
  screen.getByRole('button', {
    name: `${COMPLETE_PREFIX}${LabelSchema.parse(taskRowFor(thread).props.accessibilityLabel)}`,
  });

export const sectionHeadings = (): string[] =>
  screen
    .getAllByRole('header')
    .map((header) => LabelSchema.parse(header.props.accessibilityLabel ?? ''))
    .filter((label) => label !== '' && label !== TASKS_TITLE);

export const listedTaskThreads = (): number =>
  SectionsSchema.parse(screen.getByTestId('thread-list').props).data.reduce(
    (count, section) => count + section.data.length,
    0,
  );

const positionOf = ({ id, activeTask, lastMessageAt }: ThreadSummary) => ({
  key: id,
  priority: activeTask?.priority ?? DEFAULT_TASK_PRIORITY,
  lastMessageTime: Date.parse(lastMessageAt),
});

export const inTaskOrder = (threads: readonly ThreadSummary[]): ThreadSummary[] =>
  [...threads].sort((left, right) => compareTaskRows(positionOf(left), positionOf(right)));

export const listTaskThreads = async (client: MailClient): Promise<ThreadSummary[]> =>
  (await client.listThreads({ view: 'tasks', limit: 300 })).items;

export const taskThread = async (
  client: MailClient,
  threadId: ThreadId,
): Promise<ThreadSummary> => {
  const thread = (await listTaskThreads(client)).find(({ id }) => id === threadId);
  expect(thread).toBeDefined();
  return thread ?? (await client.getThread(threadId)).thread;
};

export const taskStates = async (
  client: MailClient,
  threadId: ThreadId,
): Promise<Record<string, TaskState>> => {
  const { items } = await client.listTasks({ threadId });
  return Object.fromEntries(items.map(({ id, state }) => [id, state]));
};

export const SECOND_TASK = demoIds.task('second');

export const addSecondTask = (state: DemoState, threadId: ThreadId = TWO_TASK_THREAD): void => {
  const task = state.tasks.find((candidate) => candidate.threadId === threadId);
  expect(task).toBeDefined();
  if (task === undefined) {
    return;
  }
  const second: Task = {
    ...task,
    id: SECOND_TASK,
    title: 'Druhá úloha vlákna',
    state: 'open',
    priority: 'low',
  };
  state.tasks = [...state.tasks, second];
};

export const addTaskThreads = (
  state: DemoState,
  count: number,
  priority: TaskPriority = 'none',
): void => {
  addBulkThreads(state, count);
  const [template] = state.tasks;
  expect(template).toBeDefined();
  if (template === undefined) {
    return;
  }
  const bulk = [...state.threads.values()].filter(({ summary }) =>
    summary.subject.startsWith(BULK_SUBJECT),
  );
  state.tasks = [
    ...state.tasks,
    ...bulk.map(
      ({ summary }, index): Task => ({
        ...template,
        id: demoIds.task(`bulk-${String(index)}`),
        threadId: summary.id,
        state: 'open',
        priority,
      }),
    ),
  ];
};

export const archiveBulkThreads = (state: DemoState): void => {
  [...state.threads.values()]
    .filter(({ summary }) => summary.subject.startsWith(BULK_SUBJECT))
    .forEach((record) => {
      record.summary = { ...record.summary, state: 'done', markedDone: false };
    });
};
