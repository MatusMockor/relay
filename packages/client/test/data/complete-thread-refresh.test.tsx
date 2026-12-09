import { queryKeys } from '@relay/client/react';
import type { ThreadDetail } from '@relay/shared';
import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { failingUpdate, UNREAD_TASK } from '../support/task-completion-client';
import { expectFinished, expectToast, undo } from '../support/task-completion-toasts';
import { renderCompletion } from '../support/task-completion-world';

describe('refreshing after a completion step', () => {
  it('refreshes the lists, the tasks and the open thread after every step', async () => {
    const world = await renderCompletion({
      onUpdate: failingUpdate((index) => index === 3 || index === 4),
      wrap: (client) => ({
        ...client,
        getThread: async (id) => structuredClone(await client.getThread(id)),
      }),
    });
    const { base, queryClient, toasts } = world;
    const keys = [queryKeys.tasks({}), queryKeys.thread(UNREAD_TASK)];
    const invalidated = () =>
      keys.map((queryKey) => queryClient.getQueryState(queryKey)?.isInvalidated);
    const load = async () => {
      await queryClient.fetchQuery({ queryKey: keys[0] ?? [], queryFn: () => base.listTasks({}) });
      await queryClient.fetchQuery<ThreadDetail>({
        queryKey: keys[1] ?? [],
        queryFn: () => base.getThread(UNREAD_TASK),
      });
      expect(invalidated()).toEqual([false, false]);
    };
    const expectRefreshed = () =>
      waitFor(() => {
        expect(invalidated()).toEqual([true, true]);
      });
    await load();
    world.check();
    await expectRefreshed();
    await load();
    undo(toasts);
    await expectToast(toasts, 'Úlohu sa nepodarilo vrátiť');
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    await expectRefreshed();
    await load();
    undo(toasts);
    await expectRefreshed();
  });
});
