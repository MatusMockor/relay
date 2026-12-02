import { remindPresets } from '@relay/client';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { toastText } from './support/composer';
import { hold } from './support/list-clients';
import { tap } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { pointerClick } from './support/swipe';
import {
  check,
  checkOf,
  expectTaskRows,
  openTasks,
  renderTasks,
  taskRow,
  taskStates,
  without,
} from './support/tasks';
import { barLabels, layer, openThread, queryLayer } from './support/thread-screen';
import { UNDO } from './support/toasts';

describe('a thread opened in Úlohy', () => {
  it('completes once on a double tap and closes at once', async () => {
    const gate = hold();
    const { queryClient, thread, updates, types } = await renderTasks({
      onUpdate: () => gate.released,
    });
    pointerClick(taskRow(thread));
    const done = await within(layer()).findByRole('button', { name: 'Hotovo' });
    await expectFinished(queryClient, ['markRead']);
    act(() => {
      done.click();
      done.click();
    });
    expect(queryLayer()).toBeNull();
    expect(toastText()).toBe('Hotovo');
    act(gate.release);
    await expectFinished(queryClient, ['markRead', 'done']);
    expect(updates).toHaveLength(2);
    expect(types()).toEqual(['markRead', 'done']);
  });

  it.each(['tasks', 'mail'] as const)(
    'offers no action while the thread opened from %s is being completed',
    async (origin) => {
      const gate = hold();
      const { queryClient, thread, types, updates } = await renderTasks({
        onUpdate: async () => {
          await gate.released;
          await Promise.reject(new Error('Server neodpovedá'));
        },
      });
      openThread(thread.id, origin);
      const done = await within(layer()).findByRole('button', { name: 'Hotovo' });
      await expectFinished(queryClient, ['markRead']);
      act(() => {
        useMobileUi.getState().closeThread();
      });
      check(thread);
      openThread(thread.id, origin);
      await within(layer()).findByRole('heading');
      expect(barLabels()).toEqual([]);
      expect(done.isConnected).toBe(false);
      act(gate.release);
      await screen.findByText('Server neodpovedá');
      await waitFor(() => {
        expect(barLabels()).toEqual(['Hotovo', 'Pripomenúť', 'Odpovedať']);
      });
      expect(types()).toEqual(['markRead']);
      expect(updates.length).toBeGreaterThan(1);
    },
  );

  it('ignores a tap on Hotovo that comes just after another completion started', async () => {
    const gate = hold();
    const { queryClient, thread, updates } = await renderTasks({ onUpdate: () => gate.released });
    const checkButton = checkOf(thread);
    pointerClick(taskRow(thread));
    const done = await within(layer()).findByRole('button', { name: 'Hotovo' });
    await expectFinished(queryClient, ['markRead']);
    act(() => {
      checkButton.click();
      done.click();
    });
    expect(queryLayer()).not.toBeNull();
    act(gate.release);
    await expectFinished(queryClient, ['markRead', 'done']);
    expect(updates).toHaveLength(2);
  });

  it('keeps the other actions unchanged', async () => {
    const { base, queryClient, items, thread, updates, types } = await renderTasks();
    const states = await taskStates(base);
    const [preset] = remindPresets(new Date());
    pointerClick(taskRow(thread));
    await within(layer()).findByRole('button', { name: 'Pripomenúť' });
    await expectFinished(queryClient, ['markRead']);
    tap('Pripomenúť');
    tap(new RegExp(`^${preset?.label ?? ''}, `));
    expect(queryLayer()).toBeNull();
    await expectFinished(queryClient, ['markRead', 'remind']);
    await expectTaskRows(without(items, thread));
    tap(UNDO);
    await expectFinished(queryClient, ['markRead', 'remind', 'cancelReminder']);
    openTasks();
    await expectTaskRows(items);
    expect(await taskStates(base)).toEqual(states);
    expect(updates).toEqual([]);
    expect(types()).toEqual(['markRead', 'remind', 'cancelReminder']);
  });
});
