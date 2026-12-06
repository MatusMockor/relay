import { activeTaskPriority, type ThreadSummary } from '@relay/shared';
import { compareTaskRows, type TaskRow } from '../rules/task-order';
import type { CompletionPhases } from './completion-store';

const positionOf = (thread: ThreadSummary): TaskRow => ({
  key: thread.id,
  priority: activeTaskPriority(thread),
  lastMessageTime: Date.parse(thread.lastMessageAt),
});

export const shownTaskThreads = (
  threads: readonly ThreadSummary[],
  phases: CompletionPhases,
): ThreadSummary[] =>
  threads
    .filter(({ id, state }) => state === 'inbox' && phases.get(id) !== 'completing')
    .sort((left, right) => compareTaskRows(positionOf(left), positionOf(right)));
