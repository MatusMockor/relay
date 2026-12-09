import { remindPresets } from '@relay/client';
import type { ThreadAction } from '@relay/shared';
import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { hold } from '../support/action-gates';
import { allDone, taskStates } from '../support/task-completion-client';
import { openThread } from '../support/task-completion-thread';
import { expectFinished, undo, undoCards } from '../support/task-completion-toasts';
import { renderCompletion } from '../support/task-completion-world';

const STARTED: readonly ThreadAction['type'][] = ['markRead', 'remind', 'cancelReminder'];

describe('a completion after an older reminder', () => {
  it('keeps the reminder of an older action that was still running when its Späť ran', async () => {
    const gate = hold();
    const holding = { on: false };
    const world = await renderCompletion({
      intercept: async (action) => {
        if (!holding.on || action.type !== 'remind') {
          return;
        }
        await gate.released;
      },
    });
    const { base, queryClient, items, toasts, types, updates } = world;
    const states = await taskStates(base);
    const [preset] = remindPresets(new Date());
    const fromTasks = await openThread(world);
    await expectFinished(queryClient, ['markRead']);
    act(() => {
      world.hook.result.current.mail.remind(fromTasks.thread(), preset?.date ?? new Date());
    });
    fromTasks.close();
    await expectFinished(queryClient, ['markRead', 'remind']);
    const { remindAt } = await world.stored();
    expect(remindAt).not.toBeNull();
    const fromMail = await openThread(world);
    act(() => {
      world.hook.result.current.mail.returnToInbox(fromMail.thread());
    });
    fromMail.close();
    await expectFinished(queryClient, STARTED);
    await world.expectShown(items);
    holding.on = true;
    const [card] = undoCards(toasts);
    const row = world.rowOf();
    act(() => {
      toasts.runAction(card?.id ?? 0);
      world.hook.result.current.complete(row);
    });
    await waitFor(() => {
      expect(types()).toEqual([...STARTED, 'remind']);
    });
    expect(updates).toEqual([]);
    act(gate.release);
    await expectFinished(queryClient, [...STARTED, 'remind', 'done']);
    expect(await world.stored()).toMatchObject({ state: 'done' });
    expect(await taskStates(base)).toEqual(allDone(states));
    undo(toasts);
    await expectFinished(queryClient, [...STARTED, 'remind', 'done', 'remind']);
    expect(await world.stored()).toMatchObject({ state: 'reminder', remindAt });
    expect(await taskStates(base)).toEqual(states);
  });
});
