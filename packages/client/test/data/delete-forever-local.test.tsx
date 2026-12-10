import { DELETE_FOREVER_FAILED, DELETED_PARTLY } from '@relay/client/mobile';
import { queryKeys } from '@relay/client/react';
import type { ThreadSummary } from '@relay/shared';
import { cleanup, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { disposeDeleteForeverWorlds, renderDeleteForever } from '../support/delete-forever-world';
import { holdFirstReply, trashedLocalThread } from '../support/local-delete-forever-world';
import type { Cleanups } from '../support/local-send-world';

const SERVER_WAIT = { timeout: 20_000, interval: 100 };

const SUITE = { timeout: 90_000 };

const idsOf = (threads: readonly ThreadSummary[]): string[] => threads.map(({ id }) => id);

describe('deleting a thread forever through the local mail core and GreenMail', SUITE, () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    cleanup();
    disposeDeleteForeverWorlds();
    for (const step of cleanups.splice(0).reverse()) {
      await step();
    }
  });

  it('shows the connection copy, not the raw provider error, when the server refuses', async () => {
    const { client, thread, mailbox } = await trashedLocalThread(cleanups, false);
    const world = renderDeleteForever(client);
    await world.cacheList({ view: 'trash' });
    await mailbox.remove();

    world.deleteForever(thread);

    await waitFor(() => {
      expect(world.messages()).toEqual([DELETE_FOREVER_FAILED]);
    }, SERVER_WAIT);
    expect(idsOf(world.listed({ view: 'trash' }))).toContain(thread.id);
  });

  it('keeps a thread that survives through its Sent reply and refetches its open detail', async () => {
    const { client, thread } = await trashedLocalThread(cleanups, true);
    const world = renderDeleteForever(client);
    await world.cacheList({ view: 'trash' });
    const detail = world.watchDetail(thread.id);
    await waitFor(() => {
      expect(detail.current.data?.messages).toHaveLength(2);
    });

    world.deleteForever(thread);

    await waitFor(() => {
      expect(world.messages()).toEqual([DELETED_PARTLY]);
    }, SERVER_WAIT);
    expect(idsOf(world.listed({ view: 'trash' }))).not.toContain(thread.id);
    await waitFor(() => {
      expect(detail.current.data?.messages).toHaveLength(1);
    });
    expect(detail.current.data?.thread.state).not.toBe('trash');
    expect(world.queryClient.getQueryData(queryKeys.thread(thread.id))).toBe(detail.current.data);
  });

  it('drops a detail read that started before the deletion and refetches the survivor', async () => {
    const local = await trashedLocalThread(cleanups, true);
    const { client, thread } = local;
    const world = renderDeleteForever(client);
    await world.cacheList({ view: 'trash' });
    const first = holdFirstReply(local, 'local.threads.get');
    const detail = world.watchDetail(thread.id);
    expect(await first.computed()).toMatchObject([
      { ok: true, data: { messages: [expect.anything(), expect.anything()] } },
    ]);

    world.deleteForever(thread);
    await waitFor(() => {
      expect(world.messages()).toEqual([DELETED_PARTLY]);
    }, SERVER_WAIT);
    first.release();
    await first.answered();

    await waitFor(() => {
      expect(detail.current.data?.messages).toHaveLength(1);
    }, SERVER_WAIT);
    expect(world.queryClient.getQueryData(queryKeys.thread(thread.id))).toBe(detail.current.data);
  });
});
