import type { MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { startActionRun } from '@relay/client/mobile';
import {
  archiveReplied,
  MAX_THREAD_READS,
  repliedThread,
  serializedThreadAction,
} from '@relay/client/react';
import type { ThreadAction, ThreadId, ThreadSummary } from '@relay/shared';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

const LATER = new Date(2027, 0, 4, 8).toISOString();

interface Gate {
  readonly opened: Promise<void>;
  readonly open: () => void;
}

const gate = (): Gate => {
  const state = { open: (): void => undefined };
  const opened = new Promise<void>((resolve) => {
    state.open = resolve;
  });
  return {
    opened,
    open: () => {
      state.open();
    },
  };
};

const firstInboxThread = async (base: MailClient): Promise<ThreadId> => {
  const [thread] = (await base.listThreads({ view: 'inbox' })).items;
  expect(thread).toBeDefined();
  return (thread as ThreadSummary).id;
};

const userReminds = (client: MailClient, id: ThreadId): Promise<ThreadSummary> => {
  expect(startActionRun(client, id, 'remind', () => false)).not.toBeNull();
  return serializedThreadAction(client, id, () =>
    client.applyThreadAction(id, { type: 'remind', at: LATER }),
  );
};

const nextTask = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

describe('archiveReplied', () => {
  it('stops reading after the limit and keeps a thread whose actions never settle', async () => {
    const base = createDemoMailClient();
    const id = await firstInboxThread(base);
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

  it('lets a reminder set while the archive is on its way reach the core after it', async () => {
    const base = createDemoMailClient();
    const id = await firstInboxThread(base);
    const posting = gate();
    const held = gate();
    const reached: ThreadAction['type'][] = [];
    const client: MailClient = {
      ...base,
      applyThreadAction: async (threadId, action) => {
        if (action.type === 'archive') {
          posting.open();
          await held.opened;
        }
        reached.push(action.type);
        return base.applyThreadAction(threadId, action);
      },
    };
    const archived = archiveReplied(client, repliedThread(new QueryClient(), client, id));
    await posting.opened;
    const reminded = userReminds(client, id);
    held.open();
    expect(await archived).toBe('archived');
    await reminded;
    expect(reached).toEqual(['archive', 'remind']);
    expect((await base.getThread(id)).thread.state).toBe('reminder');
  });

  it('keeps a thread the user acted on after the final check', async () => {
    const base = createDemoMailClient();
    const id = await firstInboxThread(base);
    const checked = gate();
    const released = gate();
    const reached: ThreadAction['type'][] = [];
    const client: MailClient = {
      ...base,
      getThread: async (threadId) => {
        const detail = await base.getThread(threadId);
        checked.open();
        return detail;
      },
      applyThreadAction: (threadId, action) => {
        reached.push(action.type);
        return base.applyThreadAction(threadId, action);
      },
    };
    const earlier = serializedThreadAction(client, id, () => released.opened);
    const archived = archiveReplied(client, repliedThread(new QueryClient(), client, id));
    await checked.opened;
    await nextTask();
    const reminded = userReminds(client, id);
    released.open();
    await earlier;
    expect(await archived).toBe('kept');
    await reminded;
    expect(reached).toEqual(['remind']);
    expect((await base.getThread(id)).thread.state).toBe('reminder');
  });
});
