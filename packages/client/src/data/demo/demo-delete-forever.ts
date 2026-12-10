import type { RealtimeEvent, ThreadDeletion } from '@relay/shared';
import { MailClientError } from '../errors';
import type { ThreadReader } from '../MailClient';
import { run } from './demo-run';
import type { DemoState, DemoThreadRecord } from './demo-state';

type DemoDeleteForeverMethods = Pick<ThreadReader, 'deleteThreadForever'>;

const HELD = new Set(['trash', 'spam']);

const deleteForever = (
  state: DemoState,
  found: DemoThreadRecord,
  emit: (event: RealtimeEvent) => void,
  at: string,
): ThreadDeletion => {
  const { summary } = found;
  if (!HELD.has(summary.state)) {
    throw new MailClientError({
      code: 'validation_failed',
      message: 'Natrvalo sa dá vymazať len konverzácia v Koši alebo v Spame.',
    });
  }
  state.threads.delete(summary.id);
  state.archive.delete(summary.id);
  emit({
    type: 'thread.removed',
    at,
    data: { threadId: summary.id, accountId: summary.accountId },
  });
  return {
    threadId: summary.id,
    deleted: found.messages.length,
    kept: 0,
    unknown: 0,
    thread: null,
  };
};

export const createDemoDeleteForever = (
  state: DemoState,
  record: (threadId: string) => DemoThreadRecord,
  emit: (event: RealtimeEvent) => void,
  now: () => Date,
): DemoDeleteForeverMethods => ({
  deleteThreadForever: (threadId) =>
    run(() => deleteForever(state, record(threadId), emit, now().toISOString())),
});
