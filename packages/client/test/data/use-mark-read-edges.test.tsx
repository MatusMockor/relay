import { queryKeys } from '@relay/client/react';
import { threadActions } from '@relay/client/mobile';
import type { ThreadDetail } from '@relay/shared';
import { act, cleanup, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { failingOn } from '../support/action-gates';
import { disposeActionClients, expectFinished } from '../support/mail-actions-client';
import { cacheDetail, findInbox, markReadWorld } from '../support/mark-read-hook';

afterEach(() => {
  cleanup();
  disposeActionClients();
});

describe('marking a thread read', () => {
  it('sends it once in StrictMode when the unread thread is already cached', async () => {
    const { base, queryClient, types, open } = markReadWorld({ strict: true });
    const { detail } = await findInbox(base, true);
    cacheDetail(queryClient, detail);
    open(detail.thread.id);
    await expectFinished(queryClient, ['markRead']);
    expect(types()).toEqual(['markRead']);
  });

  it('marks a thread that became unread again after it is reopened, not before', async () => {
    const { base, queryClient, types, open } = markReadWorld();
    const { detail } = await findInbox(base, true);
    const id = detail.thread.id;
    const opened = open(id);
    await expectFinished(queryClient, ['markRead']);
    await act(async () => {
      await base.applyThreadAction(id, { type: 'markUnread' });
      await queryClient.invalidateQueries({ queryKey: queryKeys.thread(id) });
    });
    await waitFor(() => {
      expect(opened.result.current.data?.thread.unread).toBe(true);
      expect(opened.result.current.isFetching).toBe(false);
    });
    await expectFinished(queryClient, ['markRead']);
    opened.unmount();
    open(id);
    await expectFinished(queryClient, ['markRead', 'markRead']);
    expect(types()).toEqual(['markRead', 'markRead']);
  });

  it('shows an error but keeps the thread usable, without trying again', async () => {
    const { base, queryClient, types, errors, open } = markReadWorld({
      intercept: failingOn('markRead', 'Neoznačené'),
    });
    const { detail } = await findInbox(base, true);
    const id = detail.thread.id;
    const opened = open(id);
    await expectFinished(queryClient, ['markRead']);
    expect(errors).toEqual(['Neoznačené']);
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.thread(id) });
    });
    await waitFor(() => {
      expect(queryClient.isFetching()).toBe(0);
    });
    const shown = queryClient.getQueryData<ThreadDetail>(queryKeys.thread(id));
    expect(shown?.thread.unread).toBe(true);
    expect(opened.result.current.data?.thread.id).toBe(id);
    expect(threadActions(shown ?? detail, new Set())).toEqual(['done', 'remind', 'trash', 'reply']);
    await expectFinished(queryClient, ['markRead']);
    expect(types()).toEqual(['markRead']);
    expect(errors).toEqual(['Neoznačené']);
  });
});
