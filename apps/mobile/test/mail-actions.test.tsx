import { describeWhen, listTimeLabel, remindPresets } from '@relay/client';
import type { ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAIL_VIEWS } from '../src/mail/mail-views';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { actionClient, failingOn } from './support/action-client';
import { hold } from './support/list-clients';
import { expectRows, rows, subjectOf, tap } from './support/mail-list';
import { expectFinished, recordMutations } from './support/mutation-log';
import { renderMobile } from './support/render-mobile';
import {
  AT_REST,
  cancel,
  moveBy,
  press,
  release,
  rowAction,
  rowOf,
  stubRowWidth,
  surfaceOf,
  swipe,
  swipeLook,
} from './support/swipe';
import { UNDO } from './support/toasts';

const NOW = new Date(2026, 10, 30, 10, 15);
const now = () => NOW;

const without = (items: readonly ThreadSummary[], thread: ThreadSummary | undefined) =>
  items.filter(({ id }) => id !== thread?.id);

const unreadIn = (items: readonly ThreadSummary[]): ThreadSummary | undefined => {
  const thread = items.find(({ unread }) => unread);
  expect(thread).toBeDefined();
  return thread;
};

const reminderSheet = () => within(screen.getByRole('dialog', { name: 'Pripomenúť' }));

describe('mail actions', () => {
  beforeEach(stubRowWidth);

  afterEach(() => {
    vi.restoreAllMocks();
    document.head.querySelectorAll('style').forEach((style) => {
      style.remove();
    });
  });

  it('swipes right to Hotovo and restores an unread thread', async () => {
    const { base, client, types } = actionClient();
    const { items } = await base.listThreads({ view: 'inbox' });
    const thread = unreadIn(items);
    const { queryClient } = renderMobile({ client });
    await expectRows(items);
    swipe(rowOf(thread), 117);
    expect(document.querySelector('.m-toast span')?.textContent).toBe('Hotovo');
    await expectRows(without(items, thread));
    await expectFinished(queryClient, ['done']);
    expect((await base.listThreads({ view: 'done' })).items).toContainEqual(
      expect.objectContaining({ id: thread?.id, state: 'done', markedDone: true, unread: false }),
    );
    tap(UNDO);
    expect(screen.queryByRole('button', { name: UNDO })).toBeNull();
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    await expectRows(items);
    const restored = (await base.listThreads({ view: 'inbox' })).items;
    expect(restored.find(({ id }) => id === thread?.id)).toMatchObject({
      state: 'inbox',
      unread: true,
    });
    expect(types()).toEqual(['done', 'undone', 'markUnread']);
    await waitFor(() => {
      expect(rowOf(thread).classList.contains('unread')).toBe(true);
    });
    expect(useMobileUi.getState().opened).toBeNull();
  });

  it('swipes left to pick a reminder', async () => {
    const { base, client, calls, types } = actionClient({ now });
    const { items } = await base.listThreads({ view: 'inbox' });
    const thread = unreadIn(items);
    const presets = remindPresets(NOW);
    expect(presets.length).toBeGreaterThan(2);
    const { queryClient } = renderMobile({ client, now });
    await expectRows(items);

    swipe(rowOf(thread), -117);
    const choices = reminderSheet().getAllByRole('button').slice(1);
    expect(choices.map((choice) => choice.querySelector('.m-choice-label')?.textContent)).toEqual(
      presets.map(({ label }) => label),
    );
    expect(choices.map((choice) => choice.querySelector('.m-choice-detail')?.textContent)).toEqual(
      presets.map(({ date }) => describeWhen(date, NOW).short),
    );
    expect(choices.map((choice) => choice.getAttribute('aria-label'))).toEqual(
      presets.map(({ label, date }) => `${label}, ${describeWhen(date, NOW).phrase}`),
    );
    choices.forEach((choice) => {
      expect(choice.hasAttribute('aria-pressed')).toBe(false);
    });
    expect(swipeLook(rowOf(thread))).toEqual(AT_REST);
    tap('Zavrieť');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(swipeLook(rowOf(thread))).toEqual(AT_REST);
    await expectRows(items);
    expect(calls).toEqual([]);

    const preset = presets[1];
    expect(preset).toBeDefined();
    const at = preset?.date ?? NOW;
    swipe(rowOf(thread), -117);
    tap(`${preset?.label ?? ''}, ${describeWhen(at, NOW).phrase}`);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(`Pripomenie sa ${describeWhen(at, NOW).phrase}`)).toBeDefined();
    await expectRows(without(items, thread));
    await expectFinished(queryClient, ['remind']);
    expect(calls).toEqual([
      { threadId: thread?.id, action: { type: 'remind', at: at.toISOString() } },
    ]);
    expect((await base.listThreads({ view: 'reminders' })).items).toContainEqual(
      expect.objectContaining({ id: thread?.id, remindAt: at.toISOString() }),
    );
    tap(UNDO);
    await expectFinished(queryClient, ['remind', 'cancelReminder', 'markUnread']);
    await expectRows(items);
    expect(types()).toEqual(['remind', 'cancelReminder', 'markUnread']);
  });

  it('does nothing on a short swipe, vertical scroll, edge swipe or pointercancel', async () => {
    const { base, client, calls } = actionClient();
    const { items } = await base.listThreads({ view: 'inbox' });
    renderMobile({ client });
    await expectRows(items);
    const row = rowOf(items[0]);
    const unchanged = async () => {
      expect(swipeLook(row)).toEqual(AT_REST);
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.querySelector('.m-toast')).toBeNull();
      await expectRows(items);
      expect(calls).toEqual([]);
    };

    for (const dx of [116, -116]) {
      swipe(row, dx);
      await unchanged();
    }

    press(row);
    moveBy(row, 2, 40);
    moveBy(row, 250, 40);
    release(row);
    await unchanged();

    const edge = { x: 23, y: 300 };
    press(row, edge);
    moveBy(row, 250, 0, edge);
    expect(swipeLook(row)).toEqual(AT_REST);
    release(row);
    await unchanged();

    for (const dx of [250, -250]) {
      press(row);
      moveBy(row, dx);
      expect(swipeLook(row)).toEqual({
        x: `${String(dx)}px`,
        side: dx > 0 ? 'done' : 'remind',
        armed: true,
      });
      cancel(row);
      await unchanged();
    }
    expect(useMobileUi.getState().opened).toBeNull();
  });

  it('keeps the undo when only markUnread fails', async () => {
    const { base, client, types } = actionClient({
      intercept: failingOn('markUnread', 'Neprečítané sa nepodarilo obnoviť'),
    });
    const { items } = await base.listThreads({ view: 'inbox' });
    const thread = unreadIn(items);
    const { queryClient } = renderMobile({ client });
    await expectRows(items);
    swipe(rowOf(thread), 200);
    await expectRows(without(items, thread));
    tap(UNDO);
    expect(await screen.findByText('Neprečítané sa nepodarilo obnoviť')).toBeDefined();
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    await expectRows(items);
    const restored = (await base.listThreads({ view: 'inbox' })).items;
    expect(restored.find(({ id }) => id === thread?.id)).toMatchObject({
      state: 'inbox',
      unread: false,
    });
    expect(types()).toEqual(['done', 'undone', 'markUnread']);
    expect(screen.queryByRole('button', { name: UNDO })).toBeNull();
  });

  it('undoes once and only after the action finishes', async () => {
    const first = hold();
    const { base, client, types } = actionClient({
      intercept: ({ type }) => (type === 'done' ? first.released : Promise.resolve()),
    });
    const { items } = await base.listThreads({ view: 'inbox' });
    const thread = unreadIn(items);
    const { queryClient } = renderMobile({ client });
    const mutations = recordMutations(queryClient);
    await expectRows(items);
    swipe(rowOf(thread), 200);
    await expectRows(without(items, thread));
    const undo = screen.getByRole('button', { name: UNDO });
    act(() => {
      undo.click();
      undo.click();
    });
    expect(screen.queryByRole('button', { name: UNDO })).toBeNull();
    expect(mutations()).toEqual(['submitted done']);
    act(first.release);
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(mutations()).toEqual(
      ['done', 'undone', 'markUnread'].flatMap((type) => [`submitted ${type}`, `finished ${type}`]),
    );
    expect(types()).toEqual(['done', 'undone', 'markUnread']);
    await expectRows(items);
  });

  it('has no swipes outside Doručená pošta', async () => {
    const { base, client, calls } = actionClient();
    renderMobile({ client });
    for (const view of MAIL_VIEWS.filter((name) => name !== 'inbox')) {
      const { items } = await base.listThreads({ view });
      act(() => {
        useMobileUi.getState().selectView(view);
      });
      await expectRows(items);
      expect(document.querySelectorAll('.m-swipe')).toHaveLength(0);
      expect(screen.queryAllByRole('button', { name: /^(Hotovo|Pripomenúť): / })).toEqual([]);
      const row = rows()[0] ?? document.body;
      swipe(row, 250);
      swipe(row, -250);
      expect(swipeLook(row)).toEqual(AT_REST);
      expect(screen.queryByRole('dialog')).toBeNull();
    }
    expect(calls).toEqual([]);
  });

  it('offers the swipe actions to VoiceOver', async () => {
    const { base, client, types } = actionClient({ now });
    const { items } = await base.listThreads({ view: 'inbox' });
    renderMobile({ client, now });
    await expectRows(items);
    expect(items.some(({ jiraKey }) => jiraKey !== null)).toBe(true);
    const accounts = await base.listAccounts();
    expect(accounts.length).toBeGreaterThan(1);
    items.forEach((thread) => {
      const row = rowOf(thread);
      const sender = row.querySelector('.m-row-sender')?.textContent ?? '';
      const account = accounts.find(({ id }) => id === thread.accountId)?.displayName ?? '';
      const time = listTimeLabel(thread.lastMessageAt, NOW);
      const context = `${subjectOf(thread)}, od ${sender}, ${time}, účet ${account}`;
      const buttons = [...surfaceOf(row).querySelectorAll<HTMLElement>('button')];
      expect(buttons.slice(1).map((button) => button.getAttribute('aria-label'))).toEqual([
        `Hotovo: ${context}`,
        `Pripomenúť: ${context}`,
      ]);
      buttons.slice(1).forEach((button) => {
        expect(button.parentElement).toBe(row.parentElement);
        expect(button.closest('[aria-hidden="true"]')).toBeNull();
      });
    });

    const [first, second] = items;
    const button = rowAction('Pripomenúť', rowOf(second));
    const other = rowAction('Hotovo', rowOf(first));
    act(() => {
      other.focus();
    });
    const styles = document.createElement('style');
    styles.textContent = readFileSync('src/styles/swipe.css', 'utf8');
    document.head.append(styles);
    const hidden = getComputedStyle(button);
    expect([hidden.width, hidden.height, hidden.pointerEvents]).toEqual(['1px', '1px', 'none']);
    const shown = getComputedStyle(other);
    expect([shown.width, shown.height, shown.pointerEvents]).toEqual(['auto', 'auto', 'auto']);
    expect([shown.minWidth, shown.minHeight]).toEqual(['44px', '44px']);

    fireEvent.click(button);
    expect(reminderSheet().getAllByRole('button')).toHaveLength(remindPresets(NOW).length + 1);
    tap('Zavrieť');
    fireEvent.click(other);
    await expectRows(without(items, first));
    expect(types()).toEqual(['done']);
    expect(useMobileUi.getState().opened).toBeNull();
  });
});
