import { compareTaskPriority, type TaskPriority } from '@relay/shared';

export interface TaskRow {
  readonly priority: TaskPriority;
  readonly lastMessageTime: number;
  readonly key: string;
}

export const compareTaskRows = (left: TaskRow, right: TaskRow): number =>
  compareTaskPriority(left.priority, right.priority) ||
  right.lastMessageTime - left.lastMessageTime ||
  right.key.localeCompare(left.key);
