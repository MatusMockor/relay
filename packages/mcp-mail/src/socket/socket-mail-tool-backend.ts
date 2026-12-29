import type { Page, TaskQuery, ThreadFolderQuery } from '@relay/engine';
import type {
  Draft,
  DraftContent,
  Task,
  ThreadDetail,
  ThreadId,
  ThreadSummary,
} from '@relay/shared/domain';
import type {
  CalendarEventsResult,
  CalendarRangeQuery,
  ThreadEventsResult,
} from '../backend/calendar-tool-types';
import type { MailToolBackend, NewMailTask } from '../backend/mail-tool-backend';
import { SOCKET_SCHEMAS } from './socket-protocol';
import { SocketToolConnection, type SocketConnectionOptions } from './socket-tool-connection';

export class SocketMailToolBackend implements MailToolBackend {
  constructor(private readonly connection: SocketToolConnection) {}

  static async connect(
    path: string,
    token: string,
    options: SocketConnectionOptions = {},
  ): Promise<SocketMailToolBackend> {
    return new SocketMailToolBackend(await SocketToolConnection.connect(path, token, options));
  }

  onClose(listener: () => void): void {
    this.connection.onClose(listener);
  }

  close(): void {
    this.connection.close();
  }

  listFolder(query: ThreadFolderQuery): Promise<Page<ThreadSummary>> {
    return this.connection.call('listFolder', query, SOCKET_SCHEMAS.listFolder.result);
  }

  getThread(threadId: ThreadId): Promise<ThreadDetail | null> {
    return this.connection.call('getThread', { threadId }, SOCKET_SCHEMAS.getThread.result);
  }

  listTasks(query: TaskQuery): Promise<Page<Task>> {
    return this.connection.call('listTasks', query, SOCKET_SCHEMAS.listTasks.result);
  }

  createTask(task: NewMailTask): Promise<Task> {
    return this.connection.call('createTask', task, SOCKET_SCHEMAS.createTask.result);
  }

  createDraft(content: DraftContent): Promise<Draft> {
    return this.connection.call('createDraft', content, SOCKET_SCHEMAS.createDraft.result);
  }

  listEvents(range: CalendarRangeQuery): Promise<CalendarEventsResult> {
    return this.connection.call('listEvents', range, SOCKET_SCHEMAS.listEvents.result);
  }

  getThreadEvents(threadId: ThreadId): Promise<ThreadEventsResult> {
    return this.connection.call(
      'getThreadEvents',
      { threadId },
      SOCKET_SCHEMAS.getThreadEvents.result,
    );
  }
}
