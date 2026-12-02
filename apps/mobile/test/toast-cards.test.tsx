import type { ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { failingOn } from './support/action-client';
import {
  advance,
  fillNewMail,
  openReply,
  queryEditor,
  renderCompose,
  send,
  SENT_TOAST,
  UNDO_MS,
  values,
  write,
} from './support/composer';
import { hold } from './support/list-clients';
import { expectRows, subjectOf } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { renderInbox } from './support/render-inbox';
import { rowAction, rowOf, stubRowWidth, swipe } from './support/swipe';
import { layer, openThread } from './support/thread-screen';
import { hasUndoOf, toastTexts, undo, undoButtons, undoOf } from './support/toasts';

const NOW = new Date(2026, 10, 30, 10, 15);
const now = (): Date => NOW;

const doneByButton = (thread: ThreadSummary | undefined): void => {
  fireEvent.click(rowAction('Hotovo', rowOf(thread)));
};

describe('a card for every Späť', () => {
  beforeEach(stubRowWidth);

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('keeps Späť of a waiting mail for its whole time after Hotovo on a thread', async () => {
    const { base, sent } = await renderCompose({ now });
    const [thread] = (await base.listThreads({ view: 'inbox' })).items;
    fillNewMail();
    const written = values();
    vi.useFakeTimers();
    send();
    await advance(2_000);
    doneByButton(thread);
    expect(toastTexts()).toEqual([SENT_TOAST, 'Hotovo']);
    await advance(UNDO_MS - 2_001);
    undo('Víkend');
    expect(values()).toEqual(written);
    expect(toastTexts()).toEqual(['Hotovo']);
    await advance(2_000);
    expect(toastTexts()).toEqual(['Hotovo']);
    await advance(1);
    expect(toastTexts()).toEqual([]);
    expect(sent).toEqual([]);
  });

  it('undoes the first and then the second action, each with its own name', async () => {
    const { base, items, queryClient } = await renderInbox({ now });
    const [first, second] = items;
    doneByButton(first);
    swipe(rowOf(second), 200);
    expect(toastTexts()).toEqual(['Hotovo', 'Hotovo']);
    const names = undoButtons().map((button) => button.getAttribute('aria-label'));
    expect(names).toEqual(
      [first, second].map((thread) => `Späť: Hotovo, ${subjectOf(thread as ThreadSummary)}`),
    );
    expect(undoButtons().map((button) => button.textContent)).toEqual(['Späť', 'Späť']);
    undo(subjectOf(first as ThreadSummary));
    expect(toastTexts()).toEqual(['Hotovo']);
    undo(subjectOf(second as ThreadSummary));
    expect(toastTexts()).toEqual([]);
    await waitFor(() => {
      expect(queryClient.isMutating()).toBe(0);
    });
    await expectRows(items);
    expect((await base.listThreads({ view: 'inbox' })).items).toEqual(items);
  });

  it('leaves one Späť for a thread, next to the Späť of its waiting reply', async () => {
    const { base } = await renderInbox({ now });
    const thread = (await base.listThreads({ view: 'inbox' })).items[0] as ThreadSummary;
    const subject = subjectOf(thread);
    openThread(thread.id);
    await within(layer()).findByRole('button', { name: 'Odpovedať' });
    openReply();
    write('Text', 'Pozriem sa na to');
    vi.useFakeTimers();
    send();
    doneByButton(thread);
    expect(toastTexts()).toEqual([SENT_TOAST, 'Hotovo']);
    await advance(100);
    openThread(thread.id);
    fireEvent.click(within(layer()).getByRole('button', { name: 'Vrátiť do Doručenej pošty' }));
    expect(toastTexts()).toEqual([SENT_TOAST, 'Vrátené do Doručenej pošty']);
    expect(undoButtons().at(-1)?.getAttribute('aria-label')).toBe(
      `Späť: Vrátené do Doručenej pošty, ${subject}`,
    );
  });

  it('closes only the card of the action that failed', async () => {
    const gate = hold();
    const { items, queryClient, types } = await renderInbox({
      now,
      intercept: async (action) => {
        if (action.type !== 'done') {
          return;
        }
        await gate.released;
        await failingOn('done', 'Server neodpovedá')(action);
      },
    });
    const [failed, other] = items as [ThreadSummary, ThreadSummary];
    doneByButton(failed);
    swipe(rowOf(other), -200);
    fireEvent.click(screen.getByRole('button', { name: /^Zajtra ráno/ }));
    expect(undoButtons()).toHaveLength(2);
    act(gate.release);
    expect(await screen.findByText('Server neodpovedá')).toBeDefined();
    expect(hasUndoOf(subjectOf(failed))).toBe(false);
    expect(hasUndoOf(subjectOf(other))).toBe(true);
    expect(toastTexts().at(-1)).toBe('Server neodpovedá');
    await expectFinished(queryClient, ['done', 'remind']);
    undo(subjectOf(other));
    await waitFor(() => {
      expect(types()).toContain('cancelReminder');
    });
    await expectRows(items);
  });

  it('gives every waiting mail its own Späť and never closes one to make room', async () => {
    const { base, sent } = await renderCompose({ now });
    const threads = (await base.listThreads({ view: 'inbox' })).items;
    const subjects = ['Prvý', 'Druhý', 'Tretí', 'Štvrtý'];
    vi.useFakeTimers();
    subjects.forEach((subject) => {
      fillNewMail(subject);
      send();
    });
    doneByButton(threads[0]);
    await advance(100);
    doneByButton(threads[1]);
    await advance(100);
    expect(toastTexts()).toEqual([...subjects.map(() => SENT_TOAST), 'Hotovo']);
    expect(hasUndoOf(subjectOf(threads[1] as ThreadSummary))).toBe(true);
    undo('Prvý');
    expect(values().subject).toBe('Prvý');
    expect(undoOf('Druhý')).toBeDefined();
    await advance(UNDO_MS);
    expect(sent).toHaveLength(3);
    expect(undoButtons()).toEqual([]);
  });

  it('closes the oldest Späť that is not a waiting mail when a fourth arrives', async () => {
    const { base } = await renderCompose({ now });
    const threads = (await base.listThreads({ view: 'inbox' })).items;
    vi.useFakeTimers();
    doneByButton(threads[0]);
    await advance(100);
    fillNewMail();
    send();
    for (const thread of threads.slice(1, 3)) {
      doneByButton(thread);
      await advance(100);
    }
    expect(queryEditor()).toBeNull();
    expect(undoButtons()).toHaveLength(3);
    expect(hasUndoOf(subjectOf(threads[0] as ThreadSummary))).toBe(false);
    expect(['Víkend', ...threads.slice(1, 3).map(subjectOf)].map(hasUndoOf)).toEqual([
      true,
      true,
      true,
    ]);
  });

  it('reopens a mail once, although its card was tapped twice', async () => {
    const { sent } = await renderCompose({ now });
    fillNewMail();
    vi.useFakeTimers();
    send();
    const [button] = undoButtons();
    expect(button).toBeDefined();
    act(() => {
      button?.click();
    });
    expect(toastTexts()).toEqual([]);
    write('Text', 'Nový text');
    act(() => {
      button?.click();
    });
    expect(values().body).toBe('Nový text');
    await advance(UNDO_MS);
    expect(sent).toEqual([]);
  });

  it('keeps the newer card when an older action of the thread fails late', async () => {
    const gate = hold();
    const { base, items, queryClient, types } = await renderInbox({
      now,
      intercept: async (action) => {
        if (action.type !== 'remind') {
          return;
        }
        await gate.released;
        await failingOn('remind', 'Server neodpovedá')(action);
      },
    });
    const tasks = (await base.listThreads({ view: 'tasks' })).items.map(({ id }) => id);
    const first = items.find(({ id }) => !tasks.includes(id)) as ThreadSummary;
    swipe(rowOf(first), -200);
    fireEvent.click(screen.getByRole('button', { name: /^Zajtra ráno/ }));
    await waitFor(() => {
      expect(types()).toEqual(['remind']);
    });
    openThread(first.id);
    fireEvent.click(await within(layer()).findByRole('button', { name: 'Hotovo' }));
    expect(toastTexts()).toEqual(['Hotovo']);
    act(gate.release);
    await waitFor(() => {
      expect(toastTexts()).toEqual(['Hotovo', 'Server neodpovedá']);
    });
    expect(hasUndoOf(subjectOf(first))).toBe(true);
    expect(types()).toContain('done');
    await waitFor(() => {
      expect(queryClient.isMutating()).toBe(0);
    });
  });
});
