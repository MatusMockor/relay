import { compareTaskRows, type MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient, demoIds, type DemoState } from '@relay/client/demo';
import {
  activeTaskPriority,
  type Task,
  type TaskId,
  type TaskState,
  type ThreadAction,
  type ThreadId,
  type ThreadSummary,
} from '@relay/shared';
import { expect } from 'vitest';

export const UNREAD_TASK = demoIds.thread('c-web482');

export interface Hold {
  readonly released: Promise<void>;
  readonly release: () => void;
}

export const hold = (): Hold => {
  const gate = { open: (): void => undefined };
  const released = new Promise<void>((resolve) => {
    gate.open = resolve;
  });
  return {
    released,
    release: () => {
      gate.open();
    },
  };
};

export interface TaskUpdate {
  readonly taskId: TaskId;
  readonly state: TaskState | undefined;
}

export interface TaskClientOptions {
  readonly now?: () => Date;
  readonly intercept?: (action: ThreadAction) => Promise<void>;
  readonly onUpdate?: (update: TaskUpdate, index: number) => Promise<void>;
}

export interface TaskClient {
  readonly base: MailClient;
  readonly client: MailClient;
  readonly updates: TaskUpdate[];
  readonly log: string[];
  readonly types: () => ThreadAction['type'][];
}

export const twoTaskState = (now: Date): DemoState => {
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
  now = () => new Date(),
  intercept = () => Promise.resolve(),
  onUpdate = () => Promise.resolve(),
}: TaskClientOptions = {}): TaskClient => {
  const base = createDemoMailClient({ now, state: twoTaskState(now()) });
  const calls: ThreadAction['type'][] = [];
  const updates: TaskUpdate[] = [];
  const log: string[] = [];
  return {
    base,
    updates,
    log,
    types: () => [...calls],
    client: {
      ...base,
      applyThreadAction: async (threadId, action) => {
        calls.push(action.type);
        await intercept(action);
        const thread = await base.applyThreadAction(threadId, action);
        log.push(action.type);
        return thread;
      },
      updateTask: async (taskId, patch) => {
        const update = { taskId, state: patch.state };
        updates.push(update);
        log.push(`task ${patch.state ?? ''}`);
        await onUpdate(update, updates.length);
        return base.updateTask(taskId, patch);
      },
    },
  };
};

export const failingUpdate =
  (failed: (index: number) => boolean, message = 'Úlohu sa nepodarilo vrátiť') =>
  (_update: unknown, index: number): Promise<void> =>
    failed(index) ? Promise.reject(new Error(message)) : Promise.resolve();

export const failingOn =
  (type: ThreadAction['type'], message: string) =>
  (action: ThreadAction): Promise<void> =>
    action.type === type ? Promise.reject(new Error(message)) : Promise.resolve();

const positionOf = (thread: ThreadSummary) => ({
  key: thread.id,
  priority: activeTaskPriority(thread),
  lastMessageTime: Date.parse(thread.lastMessageAt),
});

export const inTaskOrder = (threads: readonly ThreadSummary[]): ThreadSummary[] =>
  [...threads].sort((left, right) => compareTaskRows(positionOf(left), positionOf(right)));

export const listTaskThreads = async (
  client: Pick<MailClient, 'listThreads'>,
): Promise<ThreadSummary[]> => inTaskOrder((await client.listThreads({ view: 'tasks' })).items);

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
