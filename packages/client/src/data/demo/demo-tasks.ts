import {
  type AiOutput,
  compareTaskPriority,
  DEFAULT_TASK_PRIORITY,
  MANUAL_TASK_FALLBACK_TITLE,
  type ManualTaskInput,
  manualTaskTitle,
  type RealtimeEvent,
  type Task,
} from '@relay/shared';
import { MailClientError } from '../errors';
import type { MailClient, TaskListParams } from '../MailClient';
import type { DemoState } from './demo-state';
import { demoIds } from './seed/ids';

export const demoTaskFromAi = (output: AiOutput, stamp: string, sequence: number): Task | null => {
  if (output.kind !== 'createTask') {
    return null;
  }
  return {
    id: demoIds.task(`ai-${String(sequence)}`),
    userId: demoIds.user,
    threadId: output.threadId,
    jiraKey: null,
    title: output.title,
    aiWhat: output.aiWhat,
    state: 'open',
    source: 'ai',
    priority: output.priority,
    createdAt: stamp,
    updatedAt: stamp,
  };
};

const notFound = (message: string) => new MailClientError({ code: 'not_found', message });

const demoManualTask = (
  state: DemoState,
  input: ManualTaskInput,
  stamp: string,
  sequence: number,
): Task | null => {
  const record = state.threads.get(input.threadId);
  if (record === undefined) {
    return null;
  }
  return {
    id: demoIds.task(`manual-${String(sequence)}`),
    userId: demoIds.user,
    threadId: record.summary.id,
    jiraKey: null,
    title: manualTaskTitle([input.title, record.summary.subject], MANUAL_TASK_FALLBACK_TITLE),
    aiWhat: null,
    state: 'open',
    source: 'manual',
    priority: input.priority ?? DEFAULT_TASK_PRIORITY,
    createdAt: stamp,
    updatedAt: stamp,
  };
};

const matches = (task: Task, params: TaskListParams): boolean =>
  (params.state === undefined || task.state === params.state) &&
  (params.threadId === undefined || task.threadId === params.threadId);

export const createDemoTaskMethods = (
  state: DemoState,
  now: () => Date,
  emit: (event: RealtimeEvent) => void,
): Pick<MailClient, 'listTasks' | 'createTask' | 'updateTask'> => {
  let manualSequence = 0;
  return {
    listTasks: (params) =>
      Promise.resolve({
        items: state.tasks
          .filter((task) => matches(task, params))
          .sort((left, right) => compareTaskPriority(left.priority, right.priority)),
        nextCursor: null,
      }),
    createTask: (input) => {
      const stamp = now().toISOString();
      manualSequence += 1;
      const task = demoManualTask(state, input, stamp, manualSequence);
      if (task === null) {
        return Promise.reject(notFound('Konverzácia neexistuje'));
      }
      state.tasks = [task, ...state.tasks];
      emit({ type: 'task.upserted', at: stamp, data: { task } });
      return Promise.resolve(task);
    },
    updateTask: (taskId, patch) => {
      const task = state.tasks.find((item) => item.id === taskId);
      if (task === undefined) {
        return Promise.reject(notFound('Úloha neexistuje'));
      }
      const next = { ...task, ...patch, updatedAt: now().toISOString() };
      state.tasks = state.tasks.map((item) => (item.id === taskId ? next : item));
      return Promise.resolve(next);
    },
  };
};
