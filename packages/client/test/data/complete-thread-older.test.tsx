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
import { without } from '../support/task-completion-world';

describe('a completion after an older mail action', () => {
  it.each([
    ['Späť', startOlderUndo, ['done', 'undone', 'markUnread'], true],
    ['return', startOlderReturn, ['done', 'undone'], false],
  ] as const)(
    'waits for an older %s that succeeds, and its own Späť restores everything',
    async (_name, startOlder, older, unread) => {
      const gate = hold();
      const done = await renderDone({ gate, error: null });
      const { base, queryClient, items, thread, log, states, toasts, showLists } = done;
      await startOlder(done);
      await completeAfterOlder(done);
      act(gate.release);
      await expectFinished(queryClient, [...older, 'done']);
      expect(log).toEqual([...older, 'task done', 'task done', 'done']);
      expect(await done.stored()).toMatchObject({ state: 'done', markedDone: true });
      expect(await taskStates(base)).toEqual(allDone(states));
      act(showLists);
      await done.expectShown(without(items, thread));
      undo(toasts);
      const restored = unread ? (['undone', 'markUnread'] as const) : (['undone'] as const);
      await expectFinished(queryClient, [...older, 'done', ...restored]);
      expect(await taskStates(base)).toEqual(states);
      expect(await done.stored()).toMatchObject({ state: 'inbox', unread });
      await done.expectShown(items);
    },
  );

  it.each([
    ['Späť', startOlderUndo],
    ['return', startOlderReturn],
  ] as const)('finishes after an older %s that fails', async (_name, startOlder) => {
    const gate = hold();
    const done = await renderDone({ gate, error: 'Vrátenie zlyhalo' });
    const { base, queryClient, items, thread, log, states, toasts, showLists } = done;
    await startOlder(done);
    await completeAfterOlder(done);
    act(gate.release);
    await expectFinished(queryClient, ['done', 'undone']);
    expect(log).toEqual(['done', 'task done', 'task done']);
    expect(toastText(toasts)).toBe('Vrátenie zlyhalo');
    expect(await done.stored()).toMatchObject({ state: 'done', markedDone: true });
    expect(await taskStates(base)).toEqual(allDone(states));
    act(showLists);
    await done.expectShown(without(items, thread));
    undo(toasts);
    await waitFor(async () => {
      expect(await taskStates(base)).toEqual(states);
    });
    await expectFinished(queryClient, ['done', 'undone']);
    expect(await done.stored()).toMatchObject({ state: 'done', markedDone: true });
  });
});
