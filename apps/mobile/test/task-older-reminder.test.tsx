import { remindPresets } from '@relay/client';
import type { ThreadAction } from '@relay/shared';
import { act, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { hold } from './support/list-clients';
import { tap } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { pointerClick } from './support/swipe';
import { allDone, check, expectTaskRows, renderTasks, taskRow, taskStates } from './support/tasks';
import { layer, openThread } from './support/thread-screen';
import { UNDO } from './support/toasts';

const STARTED: readonly ThreadAction['type'][] = ['markRead', 'remind', 'cancelReminder'];

describe('a completion after an older reminder', () => {
  it('keeps the reminder of an older action that was still running when its Späť ran', async () => {
    const gate = hold();
    const holding = { on: false };
    const rendered = await renderTasks({
      intercept: async (action) => {
        if (!holding.on || action.type !== 'remind') {
          return;
        }
        await gate.released;
      },
    });
    const { base, queryClient, items, thread, types, stored, updates } = rendered;
    const states = await taskStates(base);
    const [preset] = remindPresets(new Date());
    pointerClick(taskRow(thread));
    await within(layer()).findByRole('button', { name: 'Pripomenúť' });
    await expectFinished(queryClient, ['markRead']);
    tap('Pripomenúť');
    tap(new RegExp(`^${preset?.label ?? ''}, `));
    await expectFinished(queryClient, ['markRead', 'remind']);
    const { remindAt } = await stored();
    expect(remindAt).not.toBeNull();
    openThread(thread.id, 'mail');
    const back = await within(layer()).findByRole('button', { name: 'Vrátiť do Doručenej pošty' });
    fireEvent.click(back, { detail: 0 });
    await expectFinished(queryClient, STARTED);
    await expectTaskRows(items);
    holding.on = true;
    act(() => {
      tap(UNDO);
      check(thread);
    });
    await waitFor(() => {
      expect(types()).toEqual([...STARTED, 'remind']);
    });
    expect(updates).toEqual([]);
    act(gate.release);
    await expectFinished(queryClient, [...STARTED, 'remind', 'done']);
    expect(await stored()).toMatchObject({ state: 'done' });
    expect(await taskStates(base)).toEqual(allDone(states));
    tap(UNDO);
    await expectFinished(queryClient, [...STARTED, 'remind', 'done', 'remind']);
    expect(await stored()).toMatchObject({ state: 'reminder', remindAt });
    expect(await taskStates(base)).toEqual(states);
  });
});
