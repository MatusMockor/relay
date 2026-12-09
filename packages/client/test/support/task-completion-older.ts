import { act, waitFor } from '@testing-library/react';
import { expect } from 'vitest';
import { type Hold, hold } from './action-gates';
import { taskStates } from './task-completion-client';
import { openThread } from './task-completion-thread';
import { expectFinished, toastText, undo } from './task-completion-toasts';
import { renderCompletion, without, type WorldOptions } from './task-completion-world';

export interface DoneOptions extends WorldOptions {
  readonly gate: Hold;
  readonly error: string | null;
}

export const renderDone = async ({ gate, error, ...options }: DoneOptions) => {
  const lists = { held: false };
  const later = hold();
  const world = await renderCompletion({
    ...options,
    intercept: async (action) => {
      if (action.type !== 'undone') {
        return;
      }
      await gate.released;
      await (error === null ? Promise.resolve() : Promise.reject(new Error(error)));
    },
    wrap: (client) => ({
      ...client,
      listThreads: async (params) => {
        if (lists.held && params.view === 'tasks') {
          await later.released;
        }
        return client.listThreads(params);
      },
    }),
  });
  const states = await taskStates(world.base);
  lists.held = true;
  act(() => {
    world.hook.result.current.mail.done(world.thread);
  });
  await expectFinished(world.queryClient, ['done']);
  return { ...world, states, showLists: later.release };
};

export type Done = Awaited<ReturnType<typeof renderDone>>;

export const startOlderUndo = ({ toasts, types }: Done): Promise<void> => {
  undo(toasts);
  return waitFor(() => {
    expect(types()).toEqual(['done', 'undone']);
  });
};

export const startOlderReturn = async (done: Done): Promise<void> => {
  const opened = await openThread(done);
  act(() => {
    done.hook.result.current.mail.returnToInbox(opened.thread());
  });
  opened.close();
  await waitFor(() => {
    expect(done.types()).toEqual(['done', 'undone']);
  });
};

export const completeAfterOlder = async (done: Done): Promise<void> => {
  const { items, thread, toasts, updates } = done;
  await done.expectShown(items);
  done.check();
  expect(toastText(toasts)).toBe('Hotovo');
  await done.expectShown(without(items, thread));
  expect(updates).toEqual([]);
};
