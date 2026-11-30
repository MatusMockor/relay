import { describeWhen, remindPresets } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import type { ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { actionClient } from './support/action-client';
import { expectRows, subjectOf, tap } from './support/mail-list';
import { renderMobile } from './support/render-mobile';
import { pointerClick, press, release, rowOf, stubRowWidth, swipe } from './support/swipe';

const NOW = new Date(2026, 10, 30, 10, 15);
const now = () => NOW;

const renderInbox = async () => {
  const { base, client } = actionClient({ now });
  const { items } = await base.listThreads({ view: 'inbox' });
  expect(items.length).toBeGreaterThan(2);
  renderMobile({ client, now });
  await expectRows(items);
  return { base, items };
};

const actionButton = (label: string, thread: ThreadSummary | undefined): HTMLElement => {
  expect(thread).toBeDefined();
  const subject = thread === undefined ? '' : subjectOf(thread);
  return screen.getByRole('button', { name: `${label}: ${subject}` });
};

const pressEnter = (button: HTMLElement): void => {
  act(() => {
    button.focus();
  });
  fireEvent.keyDown(button, { key: 'Enter' });
  fireEvent.click(button);
};

const without = (items: readonly ThreadSummary[], index: number) =>
  items.filter((_thread, position) => position !== index);

describe('focus after a row leaves the list', () => {
  beforeEach(stubRowWidth);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('moves to the next row after a keyboard action', async () => {
    const { items } = await renderInbox();
    pressEnter(actionButton('Hotovo', items[1]));
    await expectRows(without(items, 1));
    expect(document.activeElement).toBe(rowOf(items[2]));
  });

  it('moves to the previous row after the last one', async () => {
    const { items } = await renderInbox();
    const last = items.length - 1;
    pressEnter(actionButton('Hotovo', items[last]));
    await expectRows(without(items, last));
    expect(document.activeElement).toBe(rowOf(items[last - 1]));
  });

  it('moves to the next row after a reminder set from the keyboard', async () => {
    const { items } = await renderInbox();
    const [preset] = remindPresets(NOW);
    expect(preset).toBeDefined();
    pressEnter(actionButton('Pripomenúť', items[0]));
    const { phrase } = describeWhen(preset?.date ?? NOW, NOW);
    pressEnter(screen.getByRole('button', { name: `${preset?.label ?? ''}, ${phrase}` }));
    await expectRows(without(items, 0));
    expect(document.activeElement).toBe(rowOf(items[1]));
  });

  it('moves after a focused action is activated without a key', async () => {
    const { items } = await renderInbox();
    const button = actionButton('Hotovo', items[0]);
    fireEvent.pointerDown(screen.getByRole('heading', { name: 'Doručená pošta' }));
    act(() => {
      button.focus();
    });
    fireEvent.click(button);
    await expectRows(without(items, 0));
    expect(document.activeElement).toBe(rowOf(items[1]));
  });

  it('does not move after a pointer tap on a focused action', async () => {
    const { items } = await renderInbox();
    const button = actionButton('Hotovo', items[0]);
    fireEvent.keyDown(button, { key: 'Tab' });
    act(() => {
      button.focus();
    });
    press(button);
    release(button);
    pointerClick(button);
    await expectRows(without(items, 0));
    expect(document.activeElement).toBe(document.body);
  });

  it('moves to the status when the list becomes empty', async () => {
    const { base } = await renderInbox();
    const splitId = demoIds.split('jira');
    const { items } = await base.listThreads({ view: 'inbox', splitId });
    act(() => {
      useMobileUi.getState().selectSplit(splitId);
    });
    await expectRows(items);
    for (const [index, thread] of items.entries()) {
      pressEnter(actionButton('Hotovo', thread));
      await waitFor(() => {
        expect(document.querySelectorAll('.m-row')).toHaveLength(items.length - index - 1);
      });
    }
    const status = await screen.findByText('V splite Jira je všetko vybavené.');
    expect(document.activeElement).toBe(status);
  });

  it('keeps focus that has already moved elsewhere', async () => {
    const { items } = await renderInbox();
    pressEnter(actionButton('Hotovo', items[0]));
    const tab = screen.getByRole('tab', { name: 'Pošta' });
    act(() => {
      tab.focus();
    });
    await expectRows(without(items, 0));
    expect(document.activeElement).toBe(tab);
  });

  it.each(['touch', 'mouse'])('does not move after a %s swipe', async (pointer) => {
    const { items } = await renderInbox();
    const row = rowOf(items[0]);
    fireEvent.keyDown(row, { key: 'Tab' });
    if (pointer === 'mouse') {
      press(row);
      act(() => {
        row.focus();
      });
      release(row);
    }
    swipe(row, 200);
    await expectRows(without(items, 0));
    expect(document.activeElement).toBe(document.body);
  });

  it('does not move after a reminder picked by touch', async () => {
    const { items } = await renderInbox();
    const [preset] = remindPresets(NOW);
    swipe(rowOf(items[0]), -200);
    const { phrase } = describeWhen(preset?.date ?? NOW, NOW);
    tap(`${preset?.label ?? ''}, ${phrase}`);
    await expectRows(without(items, 0));
    expect(document.activeElement).toBe(document.body);
  });
});
