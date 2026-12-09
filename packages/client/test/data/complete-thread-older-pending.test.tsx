import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { hold } from '../support/action-gates';
import { allDone, taskStates } from '../support/task-completion-client';
import {
  completeAfterOlder,
  renderDone,
  startOlderReturn,
  startOlderUndo,
} from '../support/task-completion-older';
import { expectFinished, toastText, undo } from '../support/task-completion-toasts';

describe('a completion after an older pending or failing action', () => {
  it.each([
    ['succeeds', null, ['done', 'undone', 'done', 'task done', 'task done']],
    ['fails', 'Vrátenie zlyhalo', ['done', 'task done', 'task done']],
  ] as const)(
    'lets a pending Späť of a return that %s finish before any task closes',
    async (_name, error, order) => {
      const gate = hold();
      const done = await renderDone({ gate, error });
      const { base, queryClient, log, states, toasts } = done;
      await startOlderReturn(done);
      undo(toasts);
      await completeAfterOlder(done);
      act(gate.release);
      await waitFor(() => {
        expect(log).toEqual(order);
        expect(queryClient.isMutating()).toBe(0);
      });
      expect(await done.stored()).toMatchObject({ state: 'done', markedDone: true });
      expect(await taskStates(base)).toEqual(allDone(states));
    },
  );

  it('offers Späť for what is left when both the older action and the completion fail', async () => {
    const gate = hold();
    const done = await renderDone({
      gate,
      error: 'Vrátenie zlyhalo',
      onUpdate: (_update, index) =>
        index === 2 || index === 3 ? Promise.reject(new Error('Úloha zlyhala')) : Promise.resolve(),
    });
    const { base, queryClient, states, toasts, updates } = done;
    await startOlderUndo(done);
    await completeAfterOlder(done);
    act(gate.release);
    await waitFor(() => {
      expect(toastText(toasts)).toBe('Úloha zlyhala');
    });
    expect(Object.values(await taskStates(base))).toContain('done');
    undo(toasts);
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    expect(updates).toHaveLength(5);
    await expectFinished(queryClient, ['done', 'undone']);
  });
});
