import type { ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { type MobileTab, useMobileUi } from '../src/state/mobile-ui-store';
import { actionClient } from './support/action-client';
import { hold } from './support/list-clients';
import { expectRows, tap } from './support/mail-list';
import { renderMobile } from './support/render-mobile';
import { renderInbox } from './support/render-inbox';
import { pointerClick, rowOf } from './support/swipe';
import { dragEdge, findInbox, layer, openThread, queryLayer } from './support/thread-screen';

const pressEnter = (control: HTMLElement): void => {
  act(() => {
    control.focus();
  });
  fireEvent.keyDown(control, { key: 'Enter' });
  fireEvent.click(control);
};

const expectHeadingFocus = async (): Promise<void> => {
  const heading = await within(layer()).findByRole('heading');
  await waitFor(() => {
    expect(document.activeElement).toBe(heading);
  });
};

const without = (items: readonly ThreadSummary[], { id }: ThreadSummary) =>
  items.filter((thread) => thread.id !== id);

describe('focus around a thread', () => {
  it('moves to the subject and back to the tapped row', async () => {
    const { row } = await renderInbox();
    fireEvent.pointerDown(row);
    pointerClick(row);
    await expectHeadingFocus();
    tap('Späť na Doručenú poštu');
    expect(document.activeElement).toBe(row);
    fireEvent.click(row);
    await expectHeadingFocus();
    dragEdge(200);
    expect(document.activeElement).toBe(row);
  });

  it('waits for the subject without taking focus from a control', async () => {
    const gate = hold();
    const { base, client } = actionClient();
    const { thread } = await findInbox({ base }, (detail) => !detail.thread.unread);
    renderMobile({
      client: {
        ...client,
        getThread: async (id) => {
          await gate.released;
          return base.getThread(id);
        },
      },
    });
    openThread(thread.id);
    expect(document.activeElement).toBe(layer());
    expect(within(layer()).getByText('Načítavam konverzáciu…')).toBeDefined();
    const back = within(layer()).getByRole('button', { name: /^Späť na / });
    act(() => {
      back.focus();
    });
    gate.release();
    await within(layer()).findByRole('heading');
    expect(document.activeElement).toBe(back);
  });

  it('moves to the next row after a keyboard action in the thread', async () => {
    const { items, first } = await renderInbox();
    pressEnter(rowOf(first));
    await expectHeadingFocus();
    pressEnter(screen.getByRole('button', { name: 'Hotovo' }));
    await expectRows(without(items, first));
    expect(document.activeElement).toBe(rowOf(items[1]));
  });

  it('moves to the next row when the opened one left the list in the meantime', async () => {
    const { base, items } = await renderInbox();
    const second = items[1] as ThreadSummary;
    expect(items.length).toBeGreaterThan(2);
    pressEnter(rowOf(second));
    await expectHeadingFocus();
    const heading = document.activeElement;
    await act(async () => {
      await base.applyThreadAction(second.id, { type: 'done' });
    });
    await expectRows(without(items, second));
    expect(document.activeElement).toBe(heading);
    pressEnter(screen.getByRole('button', { name: 'Späť na Doručenú poštu' }));
    expect(queryLayer()).toBeNull();
    expect(document.activeElement).toBe(rowOf(items[2]));
  });

  it('returns to the same thread when its row was replaced', async () => {
    const { base, items } = await renderInbox();
    const second = items[1] as ThreadSummary;
    const before = rowOf(second);
    pressEnter(before);
    await expectHeadingFocus();
    for (const type of ['done', 'undone'] as const) {
      await act(async () => {
        await base.applyThreadAction(second.id, { type });
      });
      await expectRows(type === 'done' ? without(items, second) : items);
    }
    expect(before.isConnected).toBe(false);
    pressEnter(screen.getByRole('button', { name: 'Späť na Doručenú poštu' }));
    expect(document.activeElement).toBe(rowOf(second));
  });
});

describe('back button', () => {
  it.each([
    ['mail', 'inbox', 'Späť na Doručenú poštu'],
    ['mail', 'reminders', 'Späť na Pripomenuté'],
    ['mail', 'done', 'Späť na Hotovo'],
    ['mail', 'archive', 'Späť na Archív'],
    ['mail', 'sent', 'Späť na Odoslané'],
    ['tasks', 'inbox', 'Späť na Úlohy'],
    ['search', 'inbox', 'Späť na Hľadať'],
  ] as const)('from %s and %s is named %s', async (origin: MobileTab, view, name) => {
    const { first } = await renderInbox();
    act(() => {
      useMobileUi.getState().selectView(view);
      useMobileUi.getState().selectTab(origin);
    });
    openThread(first.id, origin);
    await within(layer()).findByRole('heading');
    const header = layer().querySelector('header') ?? document.body;
    expect(within(header).getAllByRole('button')).toEqual([screen.getByRole('button', { name })]);
    expect(within(layer()).getByText('Ukážkové dáta')).toBeDefined();
    tap(name);
    expect(useMobileUi.getState()).toMatchObject({ tab: origin, view, opened: null });
  });
});
