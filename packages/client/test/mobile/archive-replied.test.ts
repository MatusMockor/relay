import type { MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { startActionRun } from '@relay/client/mobile';
import { archiveReplied, MAX_THREAD_READS, repliedThread } from '@relay/client/react';
import type { ThreadAction, ThreadSummary } from '@relay/shared';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

describe('archiveReplied', () => {
  it('stops reading after the limit and keeps a thread whose actions never settle', async () => {
    const base = createDemoMailClient();
    const [thread] = (await base.listThreads({ view: 'inbox' })).items;
    expect(thread).toBeDefined();
    const { id } = thread as ThreadSummary;
    const reads = { count: 0 };
    const actions: ThreadAction['type'][] = [];
    const client: MailClient = {
      ...base,
      getThread: async (threadId) => {
        reads.count += 1;
        const run = startActionRun(
          client,
          threadId,
          reads.count % 2 === 0 ? 'done' : 'remind',
          () => false,
        );
        expect(run).not.toBeNull();
        return base.getThread(threadId);
      },
      applyThreadAction: (threadId, action) => {
        actions.push(action.type);
        return base.applyThreadAction(threadId, action);
      },
    };
    const replied = repliedThread(new QueryClient(), client, id);
    await archiveReplied(client, replied);
    expect(reads.count).toBe(MAX_THREAD_READS);
    expect(actions).toEqual([]);
  });
});
