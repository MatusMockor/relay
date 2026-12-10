import { DELETE_FOREVER_PROGRESS, DELETED_FOREVER } from '@relay/client/mobile';
import { DELETION_COPY } from '@relay/shared';
import { queryKeys } from '@relay/client/react';
import { act, cleanup, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { hold } from '../support/action-gates';
import { deleteForeverWorld, disposeDeleteForeverWorlds } from '../support/delete-forever-world';

afterEach(() => {
  cleanup();
  disposeDeleteForeverWorlds();
});

describe('deleting a thread forever', () => {
  it('shows progress, then removes the thread from the lists and drops its detail', async () => {
    const gate = hold();
    const world = deleteForeverWorld(() => gate.released);
    const thread = await world.cachedTrash();

    world.deleteForever(thread);

    expect(world.toasts.toasts()).toMatchObject([
      { message: DELETE_FOREVER_PROGRESS, key: thread.id, pinned: true },
    ]);
    expect(world.listedTrash().map(({ id }) => id)).toContain(thread.id);
    act(gate.release);
    await waitFor(() => {
      expect(world.messages()).toEqual([DELETED_FOREVER]);
    });
    expect(world.listedTrash().map(({ id }) => id)).not.toContain(thread.id);
    expect(world.queryClient.getQueryData(queryKeys.thread(thread.id))).toBeUndefined();
    await expect(world.base.getThread(thread.id)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('ignores a repeat while the deletion runs', async () => {
    const gate = hold();
    const world = deleteForeverWorld(() => gate.released);
    const thread = await world.cachedTrash();

    world.deleteForever(thread);
    world.deleteForever(thread);
    act(gate.release);

    await waitFor(() => {
      expect(world.messages()).toEqual([DELETED_FOREVER]);
    });
    expect(world.calls).toEqual([thread.id]);
  });

  it('keeps the row and shows the reason when the deletion is refused', async () => {
    const world = deleteForeverWorld();
    const thread = await world.cachedTrash();
    await world.base.applyThreadAction(thread.id, { type: 'restore' });

    world.deleteForever(thread);

    await waitFor(() => {
      expect(world.messages()).toEqual([DELETION_COPY.notHeld]);
    });
    expect(world.listedTrash().map(({ id }) => id)).toContain(thread.id);
    expect(world.queryClient.getQueryData(queryKeys.thread(thread.id))).toBeDefined();
  });

  it('lets the user retry after a failure', async () => {
    const world = deleteForeverWorld();
    const thread = await world.cachedTrash();
    await world.base.applyThreadAction(thread.id, { type: 'restore' });
    world.deleteForever(thread);
    await waitFor(() => {
      expect(world.messages()).toEqual([DELETION_COPY.notHeld]);
    });
    await world.base.applyThreadAction(thread.id, { type: 'trash' });

    world.deleteForever(thread);

    await waitFor(() => {
      expect(world.messages()).toContain(DELETED_FOREVER);
    });
    expect(world.calls).toEqual([thread.id, thread.id]);
    await expect(world.base.getThread(thread.id)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('keeps the progress of another deletion when one finishes', async () => {
    const first = hold();
    const second = hold();
    let firstId: string | null = null;
    const world = deleteForeverWorld((threadId) =>
      threadId === firstId ? first.released : second.released,
    );
    const one = await world.cachedTrash();
    const two = await world.cachedTrash('spam');
    firstId = one.id;

    world.deleteForever(one);
    world.deleteForever(two);
    act(first.release);

    await waitFor(() => {
      expect(world.toasts.toasts()).toMatchObject([
        { message: DELETE_FOREVER_PROGRESS, key: two.id, pinned: true },
        { message: DELETED_FOREVER },
      ]);
    });
    act(second.release);
    await waitFor(() => {
      expect(world.messages()).toEqual([DELETED_FOREVER]);
    });
  });

  it('keeps a failure on screen when another deletion succeeds right after it', async () => {
    const refused = hold();
    const deleted = hold();
    let refusedId: string | null = null;
    const world = deleteForeverWorld((threadId) =>
      threadId === refusedId ? refused.released : deleted.released,
    );
    const one = await world.cachedTrash();
    const two = await world.cachedTrash('spam');
    refusedId = one.id;
    await world.base.applyThreadAction(one.id, { type: 'restore' });
    world.deleteForever(one);
    world.deleteForever(two);

    act(refused.release);
    await waitFor(() => {
      expect(world.messages()).toEqual([DELETE_FOREVER_PROGRESS, DELETION_COPY.notHeld]);
    });
    act(deleted.release);

    await waitFor(() => {
      expect(world.messages()).toEqual([DELETION_COPY.notHeld, DELETED_FOREVER]);
    });
  });
});
