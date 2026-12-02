import { remindPresets } from '@relay/client';
import type { ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToastStore } from '../src/state/toast-store';
import { failingOn } from './support/action-client';
import { toastText } from './support/composer';
import { hold } from './support/list-clients';
import { tap } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { AT_REST, rowAction, rowOf, stubRowWidth, swipe, swipeLook } from './support/swipe';
import {
  allDone,
  check,
  expectTaskRows,
  openMail,
  openTasks,
  renderTasks,
  taskStates,
} from './support/tasks';
import { barLabels, layer, openThread, queryLayer } from './support/thread-screen';
import { UNDO } from './support/toasts';

const pickReminder = (): void => {
  const sheet = within(screen.getByRole('dialog', { name: 'Pripomenúť' }));
  const [preset] = remindPresets(new Date());
  fireEvent.click(sheet.getByRole('button', { name: new RegExp(`^${preset?.label ?? ''}, `) }));
  expect(screen.queryByRole('dialog')).toBeNull();
};

const ACTIONS: readonly (readonly [string, (thread: ThreadSummary) => void])[] = [
  [
    'a swipe to Hotovo',
    (thread) => {
      swipe(rowOf(thread), 200);
    },
  ],
  [
    'the Hotovo button of a row',
    (thread) => {
      fireEvent.click(rowAction('Hotovo', rowOf(thread)));
    },
  ],
  [
    'a swipe to a reminder',
    (thread) => {
      swipe(rowOf(thread), -200);
      pickReminder();
    },
  ],
  [
    'the Pripomenúť button of a row',
    (thread) => {
      fireEvent.click(rowAction('Pripomenúť', rowOf(thread)));
      pickReminder();
    },
  ],
];

const expectBlocked = (start: () => void, types: () => string[]): void => {
  const { toasts } = useToastStore.getState();
  const sent = types().length;
  start();
  expect(useToastStore.getState().toasts).toBe(toasts);
  expect(types()).toHaveLength(sent);
};

describe('mail actions on a thread that is being completed', () => {
  beforeEach(stubRowWidth);

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each(ACTIONS)('blocks %s and keeps Späť of the completion', async (_name, start) => {
    const gate = hold();
    const { base, queryClient, items, thread, types, stored } = await renderTasks({
      onUpdate: () => gate.released,
      intercept: failingOn('remind', 'Pripomienka zlyhala'),
    });
    const states = await taskStates(base);
    const before = await stored();
    check(thread);
    openMail();
    expectBlocked(() => {
      start(thread);
    }, types);
    act(gate.release);
    await expectFinished(queryClient, ['done']);
    expect(await stored()).toMatchObject({ state: 'done' });
    expect(await taskStates(base)).toEqual(allDone(states));
    expect(toastText()).toBe('Hotovo');
    tap(UNDO);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(await taskStates(base)).toEqual(states);
    expect(await stored()).toEqual(before);
    openTasks();
    await expectTaskRows(items);
  });

  it.each(ACTIONS)('blocks %s until the undo has restored unread', async (_name, start) => {
    const gate = hold();
    const { queryClient, thread, types, stored } = await renderTasks({
      intercept: (action) => (action.type === 'markUnread' ? gate.released : Promise.resolve()),
    });
    const before = await stored();
    check(thread);
    tap(UNDO);
    await waitFor(() => {
      expect(types()).toEqual(['done', 'undone', 'markUnread']);
    });
    openMail();
    await waitFor(() => {
      expect(rowOf(thread).isConnected).toBe(true);
    });
    expectBlocked(() => {
      start(thread);
    }, types);
    expect(toastText()).toBeNull();
    act(gate.release);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(await stored()).toEqual(before);
  });

  it('returns a swiped row to its place', async () => {
    const gate = hold();
    const { thread, types } = await renderTasks({ onUpdate: () => gate.released });
    check(thread);
    openMail();
    const row = rowOf(thread);
    vi.useFakeTimers();
    swipe(row, 200);
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(row.isConnected).toBe(true);
    expect(swipeLook(row)).toEqual(AT_REST);
    vi.useRealTimers();
    expect(types()).toEqual([]);
    act(gate.release);
    await waitFor(() => {
      expect(types()).toEqual(['done']);
    });
  });

  it('blocks a concurrent return and hides its button', async () => {
    const gate = hold();
    const { base, queryClient, thread, types, stored } = await renderTasks({
      intercept: (action) => (action.type === 'undone' ? gate.released : Promise.resolve()),
    });
    const states = await taskStates(base);
    const before = await stored();
    check(thread);
    await expectFinished(queryClient, ['done']);
    openThread(thread.id, 'mail');
    const returns = await within(layer()).findByRole('button', {
      name: 'Vrátiť do Doručenej pošty',
    });
    const undo = screen.getByRole('button', { name: UNDO });
    act(() => {
      undo.click();
      returns.click();
    });
    expect(queryLayer()).not.toBeNull();
    expect(barLabels()).toEqual([]);
    expect(toastText()).toBeNull();
    await waitFor(() => {
      expect(types()).toEqual(['done', 'undone']);
    });
    act(gate.release);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(await taskStates(base)).toEqual(states);
    expect(await stored()).toEqual(before);
    await waitFor(() => {
      expect(barLabels()).toEqual(['Hotovo', 'Pripomenúť', 'Odpovedať']);
    });
  });
});
