import { findCachedThread, queryKeys } from '@relay/client/react';
import { act, cleanup, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { hold } from '../support/action-gates';
import { disposeActionClients, expectFinished } from '../support/mail-actions-client';
import {
  cacheDetail,
  cacheInbox,
  findInbox,
  heldLoad,
  markReadWorld,
  type MarkReadWorldOptions,
} from '../support/mark-read-hook';

afterEach(() => {
  cleanup();
  disposeActionClients();
});

const openKnown = async (unread: boolean, options: MarkReadWorldOptions) => {
  const world = markReadWorld(options);
  const { detail, page } = await findInbox(world.base, unread);
  cacheInbox(world.queryClient, page);
  return { ...world, detail, id: detail.thread.id };
};

describe('what is known when the thread opens', () => {
  it('uses the unread list row at once, and the mail still loads while it is being sent', async () => {
    const load = hold();
    const send = hold();
    const { id, queryClient, types, open } = await openKnown(true, {
      wrap: heldLoad(load),
      intercept: () => send.released,
    });
    const opened = open(id);
    await waitFor(() => {
      expect(types()).toEqual(['markRead']);
    });
    expect(opened.result.current.data).toBeUndefined();
    act(load.release);
    await waitFor(() => {
      expect(opened.result.current.data?.thread.id).toBe(id);
    });
    expect(queryClient.isMutating()).toBe(1);
    act(send.release);
    await expectFinished(queryClient, ['markRead']);
    expect(types()).toEqual(['markRead']);
  });

  it('uses the unread cached detail at once, without waiting for the refresh', async () => {
    const load = hold();
    const { id, queryClient, types, detail, open } = await openKnown(false, {
      wrap: heldLoad(load),
    });
    expect(findCachedThread(queryClient, id)?.unread).toBe(false);
    cacheDetail(queryClient, { ...detail, thread: { ...detail.thread, unread: true } }, true);
    const opened = open(id);
    await waitFor(() => {
      expect(types()).toEqual(['markRead']);
    });
    expect(opened.result.current.data?.thread.id).toBe(id);
    act(load.release);
    await expectFinished(queryClient, ['markRead']);
  });

  it('marks it after the refresh when only the refresh says it is unread', async () => {
    const load = hold();
    const { base, id, queryClient, types, detail, open } = await openKnown(false, {
      wrap: heldLoad(load),
    });
    cacheDetail(queryClient, detail, true);
    await base.applyThreadAction(id, { type: 'markUnread' });
    const opened = open(id);
    expect(opened.result.current.data?.thread.id).toBe(id);
    expect(queryClient.isFetching({ queryKey: queryKeys.thread(id) })).toBe(1);
    expect(types()).toEqual([]);
    act(load.release);
    await expectFinished(queryClient, ['markRead']);
    expect(types()).toEqual(['markRead']);
  });

  it('is sent even if the thread is closed at once', async () => {
    const load = hold();
    const { id, queryClient, types, open } = await openKnown(true, { wrap: heldLoad(load) });
    open(id).unmount();
    await expectFinished(queryClient, ['markRead']);
    expect(types()).toEqual(['markRead']);
    act(load.release);
  });
});
