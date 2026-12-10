import type { MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { archiveReplied, type RepliedThread } from '@relay/client/react';
import type { ThreadAction, ThreadId, ThreadSummary } from '@relay/shared';
import { describe, expect, it } from 'vitest';

const trashedThread = async (client: MailClient): Promise<ThreadId> => {
  const [thread] = (await client.listThreads({ view: 'trash' })).items;
  expect(thread).toBeDefined();
  return (thread as ThreadSummary).id;
};

const replied = (id: ThreadId, actedAfter: boolean): RepliedThread => ({
  id,
  remindAt: null,
  actionStarts: 0,
  actedAfter,
});

const recordingActions = (base: MailClient) => {
  const actions: ThreadAction['type'][] = [];
  const client: MailClient = {
    ...base,
    applyThreadAction: (threadId, action) => {
      actions.push(action.type);
      return base.applyThreadAction(threadId, action);
    },
  };
  return { client, actions };
};

describe('archiveReplied after the thread was deleted forever', () => {
  it.each([true, false])(
    'keeps the reply without an archive when the thread is gone (acted after %s)',
    async (actedAfter) => {
      const base = createDemoMailClient();
      const id = await trashedThread(base);
      await base.deleteThreadForever(id);
      const { client, actions } = recordingActions(base);

      expect(await archiveReplied(client, replied(id, actedAfter))).toBe('kept');
      expect(actions).toEqual([]);
    },
  );

  it('keeps the reply when the thread disappears between the check and the archive', async () => {
    const base = createDemoMailClient();
    const id = await trashedThread(base);
    await base.applyThreadAction(id, { type: 'restore' });
    const client: MailClient = {
      ...base,
      applyThreadAction: async (threadId, action) => {
        await base.applyThreadAction(threadId, { type: 'trash' });
        await base.deleteThreadForever(threadId);
        return base.applyThreadAction(threadId, action);
      },
    };

    expect(await archiveReplied(client, replied(id, false))).toBe('kept');
  });
});
