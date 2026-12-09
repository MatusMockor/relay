import { afterDelivery, type DeliveryOutcome, repliedThread } from '@relay/client/react';
import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { allDone, taskStates } from '../support/task-completion-client';
import { openThread } from '../support/task-completion-thread';
import { expectFinished, undo, undoOf } from '../support/task-completion-toasts';
import { type CompletionWorld, renderCompletion, without } from '../support/task-completion-world';

const replyFromTasks = async () => {
  const world = await renderCompletion();
  const states = await taskStates(world.base);
  await openThread(world);
  await expectFinished(world.queryClient, ['markRead']);
  const replied = repliedThread(world.queryClient, world.client, world.thread.id);
  const sent: DeliveryOutcome = { kind: 'sent', messageIdHeader: null, threadId: world.thread.id };
  const deliver = async ({ client, queryClient }: CompletionWorld): Promise<void> => {
    await act(async () => {
      expect(await afterDelivery(client, queryClient, sent, replied)).toBe('done');
    });
  };
  return { ...world, states, deliver };
};

describe('completion and a reply to the same thread', () => {
  it('still archives a reply that was waiting when the completion was undone', async () => {
    const world = await replyFromTasks();
    const { base, items, thread, states, toasts, types } = world;
    world.check();
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(allDone(states));
    });
    undoOf(toasts, thread);
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    await waitFor(async () => {
      expect(await world.stored()).toMatchObject({ state: 'inbox' });
    });
    await world.deliver(world);
    expect(await world.stored()).toMatchObject({ state: 'done', markedDone: false });
    expect(types()).toEqual(['markRead', 'done', 'undone', 'archive']);
    expect(await taskStates(base)).toEqual(states);
    await world.expectShown(without(items, thread));
  });

  it('restores the inbox and tasks when Späť comes after the reply was archived', async () => {
    const world = await replyFromTasks();
    const { base, queryClient, items, states, toasts, types } = world;
    world.check();
    await expectFinished(queryClient, ['markRead', 'done']);
    await world.deliver(world);
    expect(types()).toEqual(['markRead', 'done', 'archive']);
    expect(await world.stored()).toMatchObject({ state: 'done' });
    undo(toasts);
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    await waitFor(async () => {
      expect(await world.stored()).toMatchObject({ state: 'inbox' });
    });
    await world.expectShown(items);
  });
});
