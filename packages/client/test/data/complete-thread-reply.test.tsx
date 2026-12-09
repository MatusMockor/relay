import type { ToastStore } from '@relay/client/mobile';
import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { allDone, taskStates } from '../support/task-completion-client';
import { queueReply, REPLY_ABOUT } from '../support/task-completion-reply';
import { openThread } from '../support/task-completion-thread';
import { expectFinished, undoCards, undoOf } from '../support/task-completion-toasts';
import { renderCompletion, without } from '../support/task-completion-world';

const replyFromTasks = async () => {
  const world = await renderCompletion();
  const states = await taskStates(world.base);
  await openThread(world);
  await expectFinished(world.queryClient, ['markRead']);
  const reply = await queueReply(world);
  return { ...world, states, deliver: reply.deliver };
};

const undoAbouts = (toasts: ToastStore): string[] =>
  undoCards(toasts).map(({ action }) => action?.about ?? '');

describe('completion and a reply to the same thread', () => {
  it('still archives a reply that was waiting when the completion was undone', async () => {
    const world = await replyFromTasks();
    const { base, items, thread, states, toasts, types } = world;
    world.check();
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(allDone(states));
    });
    expect(undoCards(toasts)).toHaveLength(2);
    undoOf(toasts, thread);
    expect(undoAbouts(toasts)).toHaveLength(1);
    expect(undoAbouts(toasts)[0]?.startsWith(REPLY_ABOUT)).toBe(true);
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    await waitFor(async () => {
      expect(await world.stored()).toMatchObject({ state: 'inbox' });
    });
    expect(undoAbouts(toasts)).toHaveLength(1);
    await world.deliver();
    expect(await world.stored()).toMatchObject({ state: 'done', markedDone: false });
    expect(types()).toEqual(['markRead', 'done', 'undone', 'archive']);
    expect(await taskStates(base)).toEqual(states);
    await world.expectShown(without(items, thread));
  });

  it('restores the inbox and tasks when Späť comes after the reply was archived', async () => {
    const world = await replyFromTasks();
    const { base, queryClient, items, thread, states, toasts, types } = world;
    world.check();
    await expectFinished(queryClient, ['markRead', 'done']);
    await world.deliver();
    expect(types()).toEqual(['markRead', 'done', 'archive']);
    expect(await world.stored()).toMatchObject({ state: 'done' });
    expect(undoAbouts(toasts).some((about) => about.startsWith(REPLY_ABOUT))).toBe(false);
    undoOf(toasts, thread);
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    await waitFor(async () => {
      expect(await world.stored()).toMatchObject({ state: 'inbox' });
    });
    await world.expectShown(items);
  });
});
