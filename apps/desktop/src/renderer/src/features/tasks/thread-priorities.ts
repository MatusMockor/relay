import { compareTaskRows, type TaskRow } from '@relay/client';
import { DEFAULT_TASK_PRIORITY, type TaskPriority, type ThreadSummary } from '@relay/shared';
import type { ListItem } from '../mail/list-items';
import type { PendingPriorities } from './pending-priorities';

export type PriorityOf = (item: ListItem) => TaskPriority;

export const threadPriority = (
  thread: Pick<ThreadSummary, 'activeTask'>,
  pending: PendingPriorities,
): TaskPriority => {
  if (thread.activeTask == null) {
    return DEFAULT_TASK_PRIORITY;
  }
  return pending[thread.activeTask.id] ?? thread.activeTask.priority;
};

export const priorityOfItem =
  (pending: PendingPriorities): PriorityOf =>
  (item) => {
    if (item.kind !== 'thread') {
      return DEFAULT_TASK_PRIORITY;
    }
    return threadPriority(item.thread, pending);
  };

const lastMessageTime = (item: ListItem): number =>
  item.kind === 'thread' ? Date.parse(item.thread.lastMessageAt) : 0;

const taskRowOf = (item: ListItem, priorityOf: PriorityOf): TaskRow => ({
  priority: priorityOf(item),
  lastMessageTime: lastMessageTime(item),
  key: item.key,
});

export const orderTaskItems = <Item extends ListItem>(
  items: readonly Item[],
  priorityOf: PriorityOf,
): Item[] =>
  items
    .map((item) => ({ item, row: taskRowOf(item, priorityOf) }))
    .sort((left, right) => compareTaskRows(left.row, right.row))
    .map(({ item }) => item);
