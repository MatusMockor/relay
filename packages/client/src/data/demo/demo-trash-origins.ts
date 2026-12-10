import type { ThreadAction, ThreadId, ThreadSummary } from '@relay/shared';

export class DemoTrashOrigins {
  private readonly doneBefore = new Map<ThreadId, boolean>();

  remember(action: ThreadAction, before: ThreadSummary): void {
    if (action.type !== 'trash' || before.state === 'trash') {
      return;
    }
    if (before.state !== 'done') {
      this.doneBefore.delete(before.id);
      return;
    }
    this.doneBefore.set(before.id, before.markedDone === true);
  }

  settle(action: ThreadAction, thread: ThreadSummary): ThreadSummary {
    if (action.type !== 'restore' && action.type !== 'undoTrash') {
      return thread;
    }
    const markedDone = this.doneBefore.get(thread.id);
    this.doneBefore.delete(thread.id);
    if (markedDone === undefined) {
      return thread;
    }
    return { ...thread, state: 'done', markedDone };
  }
}
