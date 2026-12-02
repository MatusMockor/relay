import { fireEvent, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { advance, field, openReply, send, UNDO_MS, write } from './support/composer';
import { subjectOf, tap } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { pointerClick } from './support/swipe';
import {
  allDone,
  checkOf,
  expectTaskRows,
  renderTasks,
  taskRow,
  taskStates,
  without,
} from './support/tasks';
import { layer, queryLayer } from './support/thread-screen';
import { undo, UNDO, undoButtons } from './support/toasts';

describe('completion and a reply to the same thread', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const replyFromTasks = async () => {
    const rendered = await renderTasks();
    const states = await taskStates(rendered.base);
    pointerClick(taskRow(rendered.thread));
    await within(layer()).findByRole('button', { name: 'Odpovedať' });
    await expectFinished(rendered.queryClient, ['markRead']);
    openReply();
    write('Text', 'Pozriem sa na to');
    vi.useFakeTimers();
    send();
    return { ...rendered, states };
  };

  it('still archives a reply that was waiting when the completion was undone', async () => {
    const { base, items, thread, states, stored, types } = await replyFromTasks();
    checkOf(thread).click();
    await advance(100);
    expect(await taskStates(base)).toEqual(allDone(states));
    undo(subjectOf(thread));
    expect(undoButtons()).toHaveLength(1);
    await advance(100);
    expect(await taskStates(base)).toEqual(states);
    expect(await stored()).toMatchObject({ state: 'inbox' });
    await advance(UNDO_MS);
    expect(await stored()).toMatchObject({ state: 'done', markedDone: false });
    expect(types()).toEqual(['markRead', 'done', 'undone', 'archive']);
    expect(await taskStates(base)).toEqual(states);
    vi.useRealTimers();
    await expectTaskRows(without(items, thread));
  });

  it('restores the inbox and tasks when Späť comes after the reply was archived', async () => {
    const { base, items, thread, states, stored, types } = await replyFromTasks();
    await advance(UNDO_MS - 500);
    checkOf(thread).click();
    await advance(1_000);
    expect(types()).toEqual(['markRead', 'done', 'archive']);
    expect(await stored()).toMatchObject({ state: 'done' });
    tap(UNDO);
    await advance(100);
    expect(await taskStates(base)).toEqual(states);
    expect(await stored()).toMatchObject({ state: 'inbox' });
    vi.useRealTimers();
    await expectTaskRows(items);
  });

  it('keeps Späť of a reply that was tapped before the completion', async () => {
    const { base, queryClient, thread, stored } = await replyFromTasks();
    tap(UNDO);
    expect(field('Text').value).toBe('Pozriem sa na to');
    expect(queryLayer()).not.toBeNull();
    tap('Zavrieť');
    tap('Zahodiť');
    vi.useRealTimers();
    await within(layer()).findByRole('button', { name: 'Hotovo' });
    fireEvent.click(within(layer()).getByRole('button', { name: 'Hotovo' }));
    expect(queryLayer()).toBeNull();
    await expectFinished(queryClient, ['markRead', 'done']);
    expect(await stored()).toMatchObject({ id: thread.id, state: 'done', markedDone: true });
    expect(new Set(Object.values(await taskStates(base)))).toEqual(new Set(['done']));
  });
});
