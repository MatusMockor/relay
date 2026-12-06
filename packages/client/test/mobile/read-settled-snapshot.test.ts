import { createDemoMailClient } from '@relay/client/demo';
import { readSettledSnapshot } from '@relay/client/react';
import type { ThreadActionInput } from '@relay/client/react';
import type { ThreadAction, ThreadSummary } from '@relay/shared';
import { MutationObserver, QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

interface HeldMutation {
  readonly release: () => void;
  readonly settled: Promise<unknown>;
}

const startHeld = (
  queryClient: QueryClient,
  thread: ThreadSummary,
  action: ThreadAction,
): HeldMutation => {
  const gate: { open: () => void } = { open: () => undefined };
  const held = new Promise<void>((resolve) => {
    gate.open = resolve;
  });
  const observer = new MutationObserver<void, Error, ThreadActionInput>(queryClient, {
    mutationFn: () => held,
  });
  return {
    release: () => {
      gate.open();
    },
    settled: observer.mutate({ threadId: thread.id, action }),
  };
};

const unreadThreads = async (): Promise<readonly ThreadSummary[]> => {
  const { items } = await createDemoMailClient().listThreads({ view: 'inbox', limit: 200 });
  return items.map((thread) => ({ ...thread, unread: true }));
};

describe('readSettledSnapshot', () => {
  it('treats the thread as read while its markRead is pending', async () => {
    const [thread] = await unreadThreads();
    expect(thread).toBeDefined();
    if (thread === undefined) {
      return;
    }
    const queryClient = new QueryClient();
    const markRead = startHeld(queryClient, thread, { type: 'markRead' });

    expect(readSettledSnapshot(queryClient, thread)).toEqual({ ...thread, unread: false });

    markRead.release();
    await markRead.settled;
    expect(readSettledSnapshot(queryClient, thread)).toBe(thread);
  });

  it('keeps the snapshot for other actions and other threads', async () => {
    const [thread, other] = await unreadThreads();
    expect(thread).toBeDefined();
    expect(other).toBeDefined();
    if (thread === undefined || other === undefined) {
      return;
    }
    const queryClient = new QueryClient();
    const markUnread = startHeld(queryClient, thread, { type: 'markUnread' });
    const otherRead = startHeld(queryClient, other, { type: 'markRead' });

    expect(readSettledSnapshot(queryClient, thread)).toBe(thread);

    markUnread.release();
    otherRead.release();
    await Promise.all([markUnread.settled, otherRead.settled]);
  });
});
