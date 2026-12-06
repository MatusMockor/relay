import {
  DEFAULT_TASK_PRIORITY,
  MANUAL_TASK_FALLBACK_TITLE,
  type ManualTaskInput,
  ManualTaskInputSchema,
  manualTaskTitle,
  type RealtimeEvent,
  type Task,
} from '@relay/shared';
import { MailClientError } from '../errors';
import type { MailClient } from '../MailClient';
import type { DemoState, DemoThreadRecord } from './demo-state';
import { demoIds } from './seed/ids';

export interface DemoTaskWriteOptions {
  readonly hold?: () => Promise<void>;
}

const INVALID_TASK = new MailClientError({
  code: 'validation_failed',
  message: 'Úlohu sa nepodarilo uložiť, údaje nie sú platné.',
});

const MISSING_THREAD = new MailClientError({
  code: 'not_found',
  message: 'Konverzácia neexistuje',
});

const manualTask = (
  record: DemoThreadRecord,
  input: ManualTaskInput,
  stamp: string,
  sequence: number,
): Task => ({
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
});

export const createDemoManualTask = (
  state: DemoState,
  now: () => Date,
  emit: (event: RealtimeEvent) => void,
  options: DemoTaskWriteOptions = {},
): Pick<MailClient, 'createTask'> => {
  let sequence = 0;
  return {
    createTask: async (input) => {
      const parsed = ManualTaskInputSchema.safeParse(input);
      if (!parsed.success) {
        throw INVALID_TASK;
      }
      await options.hold?.();
      const record = state.threads.get(parsed.data.threadId);
      if (record === undefined) {
        throw MISSING_THREAD;
      }
      sequence += 1;
      const stamp = now().toISOString();
      const task = manualTask(record, parsed.data, stamp, sequence);
      state.tasks = [task, ...state.tasks];
      emit({ type: 'task.upserted', at: stamp, data: { task } });
      return task;
    },
  };
};
