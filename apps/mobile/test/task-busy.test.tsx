import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { failingOn } from './support/action-client';
import { hold } from './support/list-clients';
import { tap } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { pointerClick } from './support/swipe';
import {
  check,
  checkOf,
  expectTaskRows,
  expectToast,
  failingUpdate,
  renderTasks,
  taskRow,
  taskStates,
} from './support/tasks';
import { barLabels, layer, openThread } from './support/thread-screen';
import { UNDO } from './support/toasts';

describe('a busy thread in Úlohy', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('enables its completion button only after unread is restored', async () => {
    const gate = hold();
    const { queryClient, items, thread, types } = await renderTasks({
      intercept: async (action) => {
        if (action.type === 'markUnread') {
          await gate.released;
        }
        await failingOn('markUnread', 'Neprečítané sa neobnovilo')(action);
      },
    });
    pointerClick(checkOf(thread));
    tap(UNDO);
    await expectTaskRows(items);
    await waitFor(() => {
      expect(types()).toEqual(['done', 'undone', 'markUnread']);
    });
    expect(checkOf(thread).disabled).toBe(true);
    expect(checkOf(items[0]).disabled).toBe(false);
    openThread(thread.id, 'tasks');
    await within(layer()).findByRole('heading');
    expect(barLabels()).toEqual([]);
    act(gate.release);
    await waitFor(() => {
      expect(barLabels()).toEqual(['Hotovo', 'Pripomenúť', 'Odpovedať']);
    });
    act(() => {
      useMobileUi.getState().closeThread();
    });
    expect(checkOf(thread).disabled).toBe(false);
    expect(queryClient.isMutating()).toBe(0);
  });

  it('stays busy without a gap when Späť is tapped again before unread is restored', async () => {
    const gate = hold();
    const { base, items, thread, types, updates } = await renderTasks({
      onUpdate: failingUpdate((index) => index === 4),
      intercept: (action) => (action.type === 'markUnread' ? gate.released : Promise.resolve()),
    });
    const states = await taskStates(base);
    pointerClick(checkOf(thread));
    tap(UNDO);
    await expectToast('Úlohu sa nepodarilo vrátiť');
    await waitFor(() => {
      expect(types()).toEqual(['done', 'undone', 'markUnread']);
    });
    await expectTaskRows(items);
    const button = checkOf(thread);
    const changes: boolean[] = [];
    const observer = new MutationObserver(() => {
      changes.push(button.disabled);
    });
    observer.observe(button, { attributes: true });
    tap(UNDO);
    expect(button.disabled).toBe(true);
    expect(updates).toHaveLength(4);
    act(gate.release);
    await waitFor(() => {
      expect(checkOf(thread).disabled).toBe(false);
    });
    expect(checkOf(thread)).toBe(button);
    expect(changes).toEqual([false]);
    observer.disconnect();
    expect(updates).toHaveLength(5);
    expect(await taskStates(base)).toEqual(states);
    expect(types()).toEqual(['done', 'undone', 'markUnread']);
  });

  const renderPartialUndo = async () => {
    const gate = hold();
    const rendered = await renderTasks({
      onUpdate: async (update, index) => {
        if (index === 5) {
          await gate.released;
        }
        await failingUpdate((failed) => failed === 4)(update, index);
      },
    });
    const { queryClient, items, thread } = rendered;
    check(thread);
    tap(UNDO);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    await expectTaskRows(items);
    await waitFor(() => {
      expect(checkOf(thread).disabled).toBe(false);
    });
    return { ...rendered, gate };
  };

  const blurWhenDisabled = (button: HTMLButtonElement): void => {
    const setAttribute = button.setAttribute.bind(button);
    vi.spyOn(button, 'setAttribute').mockImplementation((name, value) => {
      if (name === 'disabled') {
        button.blur();
      }
      setAttribute(name, value);
    });
  };

  it.each([
    ['keeps', () => undefined],
    ['drops', blurWhenDisabled],
  ])('moves focus to the row when the browser %s it on disabling', async (_name, prepare) => {
    const { items, thread, gate } = await renderPartialUndo();
    const button = checkOf(thread);
    const row = taskRow(thread);
    prepare(button);
    fireEvent.keyDown(button, { key: 'Tab' });
    act(() => {
      button.focus();
    });
    fireEvent.click(screen.getByRole('button', { name: UNDO }), { detail: 0 });
    expect(button.disabled).toBe(true);
    expect(document.activeElement).toBe(row);
    act(gate.release);
    await waitFor(() => {
      expect(button.disabled).toBe(false);
    });
    await expectTaskRows(items);
    expect(taskRow(thread)).toBe(row);
    expect(checkOf(thread)).toBe(button);
    expect(document.activeElement).toBe(row);
  });

  it.each([
    ['the focused row', 'keyboard'],
    ['focus after a touch', 'touch'],
  ] as const)('does not move %s', async (_name, input) => {
    const { thread, gate } = await renderPartialUndo();
    const button = checkOf(thread);
    blurWhenDisabled(button);
    const row = taskRow(thread);
    act(() => {
      (input === 'touch' ? button : row).focus();
    });
    if (input === 'touch') {
      tap(UNDO);
    }
    if (input === 'keyboard') {
      fireEvent.click(screen.getByRole('button', { name: UNDO }), { detail: 0 });
    }
    expect(button.disabled).toBe(true);
    expect(document.activeElement === row).toBe(input === 'keyboard');
    act(gate.release);
    await waitFor(() => {
      expect(button.disabled).toBe(false);
    });
  });

  it('does not take focus from another row', async () => {
    const { items, thread, gate } = await renderPartialUndo();
    const other = checkOf(items.find(({ id }) => id !== thread.id));
    act(() => {
      other.focus();
    });
    fireEvent.click(screen.getByRole('button', { name: UNDO }), { detail: 0 });
    expect(checkOf(thread).disabled).toBe(true);
    expect(document.activeElement).toBe(other);
    act(gate.release);
    await waitFor(() => {
      expect(checkOf(thread).disabled).toBe(false);
    });
    expect(document.activeElement).toBe(other);
  });

  it('does not take focus when its button has already lost it', async () => {
    const { thread, gate } = await renderPartialUndo();
    const button = checkOf(thread);
    act(() => {
      button.focus();
      button.blur();
    });
    expect(document.activeElement).toBe(document.body);
    fireEvent.click(screen.getByRole('button', { name: UNDO }), { detail: 0 });
    expect(button.disabled).toBe(true);
    expect(document.activeElement).toBe(document.body);
    act(gate.release);
    await waitFor(() => {
      expect(button.disabled).toBe(false);
    });
  });
});
