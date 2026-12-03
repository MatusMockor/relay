import {
  DEFAULT_TASK_PRIORITY,
  MANUAL_TASK_FALLBACK_TITLE,
  ManualTaskInputSchema,
  type ManualTaskInput,
  type Task,
  type UserId,
} from '@relay/shared/domain';
import { NotFoundError, ValidationError } from '../../errors';
import type { Clock } from '../../ports/clock';
import type { IdGenerator } from '../../ports/id-generator';
import type { ThreadRepository } from '../../ports/thread-repository';
import { manualTaskTitle } from './manual-task-title';

export class ManualTaskBuilder {
  constructor(
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async build(threads: ThreadRepository, userId: UserId, input: ManualTaskInput): Promise<Task> {
    const parsed = ManualTaskInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError('Invalid manual task input', { cause: parsed.error });
    }
    const thread = await threads.findById(userId, parsed.data.threadId);
    if (thread === null) {
      throw new NotFoundError('Thread', parsed.data.threadId);
    }
    const now = this.clock.now().toISOString();
    return {
      id: this.ids.generate('task'),
      userId,
      threadId: thread.id,
      jiraKey: null,
      title: manualTaskTitle([parsed.data.title, thread.subject], MANUAL_TASK_FALLBACK_TITLE),
      aiWhat: null,
      state: 'open',
      source: 'manual',
      priority: parsed.data.priority ?? DEFAULT_TASK_PRIORITY,
      createdAt: now,
      updatedAt: now,
    };
  }
}
