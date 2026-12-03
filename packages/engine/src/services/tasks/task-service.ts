import type { TaskListQuery, TaskPage, UpdateTaskBody } from '@relay/shared/api';
import {
  DEFAULT_TASK_PRIORITY,
  type ManualTaskInput,
  type Task,
  type TaskId,
  type UserId,
} from '@relay/shared/domain';
import { NotFoundError } from '../../errors';
import type { Clock } from '../../ports/clock';
import type { IdGenerator } from '../../ports/id-generator';
import type { TaskChanges, TaskRepository } from '../../ports/task-repository';
import type { ThreadRepository } from '../../ports/thread-repository';
import type { EngineEvents } from '../shared/engine-events';
import type { UserSettingsReader } from '../shared/user-settings-reader';
import type { JiraTaskEvent } from '../sync/jira-task-sink';
import { AiTaskBuilder, type AiTaskInput } from './ai-task-builder';
import { jiraTaskTitle, routesJiraEventToTasks } from './jira-task-planner';
import { ManualTaskBuilder } from './manual-task-builder';

export interface TaskServiceDeps {
  readonly tasks: TaskRepository;
  readonly threads: ThreadRepository;
  readonly settings: UserSettingsReader;
  readonly events: EngineEvents;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export class TaskService {
  private readonly aiTasks: AiTaskBuilder;
  private readonly manualTasks: ManualTaskBuilder;

  constructor(private readonly deps: TaskServiceDeps) {
    this.aiTasks = new AiTaskBuilder(deps.clock, deps.ids);
    this.manualTasks = new ManualTaskBuilder(deps.clock, deps.ids);
  }

  list(userId: UserId, query: TaskListQuery): Promise<TaskPage> {
    return this.deps.tasks.list(userId, {
      state: query.state ?? null,
      ...(query.threadId === undefined ? {} : { threadId: query.threadId }),
      cursor: query.cursor ?? null,
      limit: query.limit,
    });
  }

  update(userId: UserId, taskId: TaskId, patch: UpdateTaskBody): Promise<Task> {
    return this.change(userId, taskId, {
      ...(patch.state === undefined ? {} : { state: patch.state }),
      ...(patch.title === undefined ? {} : { title: patch.title }),
      ...(patch.priority === undefined ? {} : { priority: patch.priority }),
      updatedAt: this.now(),
    });
  }

  async applyJiraEvent(userId: UserId, event: JiraTaskEvent): Promise<Task | null> {
    const settings = await this.deps.settings.read(userId);
    if (!routesJiraEventToTasks(settings.jira, event)) {
      return null;
    }
    const now = this.now();
    const { task, created } = await this.deps.tasks.createOrGetByJiraKey({
      id: this.deps.ids.generate('task'),
      userId,
      threadId: event.threadId,
      jiraKey: event.classification.jiraKey,
      title: jiraTaskTitle(event),
      aiWhat: null,
      state: 'open',
      source: 'jira',
      priority: DEFAULT_TASK_PRIORITY,
      createdAt: now,
      updatedAt: now,
    });
    if (created) {
      await this.deps.events.emit(userId, 'task.upserted', { task });
      return task;
    }
    return this.change(userId, task.id, {
      threadId: event.threadId,
      state: 'open',
      updatedAt: now,
    });
  }

  async createFromAi(userId: UserId, input: AiTaskInput): Promise<Task> {
    return this.save(userId, await this.aiTasks.build(this.deps.threads, userId, input));
  }

  async createManual(userId: UserId, input: ManualTaskInput): Promise<Task> {
    return this.save(userId, await this.manualTasks.build(this.deps.threads, userId, input));
  }

  private async change(userId: UserId, taskId: TaskId, changes: TaskChanges): Promise<Task> {
    const task = await this.deps.tasks.update(userId, taskId, changes);
    if (task === null) {
      throw new NotFoundError('Task', taskId);
    }
    await this.deps.events.emit(userId, 'task.upserted', { task });
    return task;
  }

  private async save(userId: UserId, task: Task): Promise<Task> {
    const saved = await this.deps.tasks.upsert(task);
    await this.deps.events.emit(userId, 'task.upserted', { task: saved });
    return saved;
  }

  private now(): string {
    return this.deps.clock.now().toISOString();
  }
}
