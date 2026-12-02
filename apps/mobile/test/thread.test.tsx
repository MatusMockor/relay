import { describeWhen, MailClientError, remindPresets } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import type { ThreadAction, ThreadSummary } from '@relay/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { actionClient } from './support/action-client';
import { expectRows, listScroller, rows, selectedSplits, tap } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { renderMobile } from './support/render-mobile';
import { pointerClick, rowOf, stubRowWidth, surfaceOf } from './support/swipe';
import {
  barLabels,
  dragEdge,
  findInbox,
  layer,
  messages,
  olderButtons,
  openThread,
  queryLayer,
  renderThread,
} from './support/thread-screen';
import { UNDO } from './support/toasts';

const NOW = new Date(2026, 10, 30, 10, 15);
const now = () => NOW;

describe('thread screen', () => {
  beforeEach(stubRowWidth);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('opens the last message and expands older ones', async () => {
    const found = await findInbox(actionClient({ now }), (detail) => detail.messages.length > 2);
    const { detail } = await renderThread(found.thread.id, { now });
    const last = detail.messages.length - 1;
    const bodyOf = (index: number) =>
      (detail.messages[index]?.textBody ?? '').split('\n').find((line) => line.length > 20) ?? '';
    expect(bodyOf(0)).not.toBe('');
    expect(messages()).toHaveLength(detail.messages.length);
    expect(olderButtons()).toHaveLength(last);
    expect(olderButtons().map((button) => button.getAttribute('aria-expanded'))).toEqual(
      olderButtons().map(() => 'false'),
    );
    expect(messages().map((message) => message.querySelector('.m-text') !== null)).toEqual(
      detail.messages.map((_message, index) => index === last),
    );
    expect(messages()[last]?.textContent).toContain(bodyOf(last));
    const oldest = olderButtons()[0] ?? document.body;
    pointerClick(oldest);
    expect(olderButtons()[0]).toBe(oldest);
    expect(oldest.getAttribute('aria-expanded')).toBe('true');
    expect(messages()[0]?.querySelector('.m-text')?.textContent).toContain(bodyOf(0));
    expect(messages()[last]?.querySelector('.m-text')).not.toBeNull();
    pointerClick(oldest);
    expect(oldest.getAttribute('aria-expanded')).toBe('false');
    expect(messages()[0]?.querySelector('.m-text')).toBeNull();
  });

  it('marks an unread thread read once', async () => {
    const source = actionClient();
    const unread = await findInbox(source, ({ thread }) => thread.unread);
    const read = await findInbox(source, ({ thread }) => !thread.unread);
    const { base, calls, queryClient } = await renderThread(unread.thread.id);
    await expectFinished(queryClient, ['markRead']);
    expect(calls).toEqual([{ threadId: unread.thread.id, action: { type: 'markRead' } }]);
    expect((await base.getThread(unread.thread.id)).thread.unread).toBe(false);
    openThread(read.thread.id);
    await waitFor(() => {
      expect(layer().textContent).toContain(read.messages.at(-1)?.snippet.slice(0, 20));
    });
    await expectFinished(queryClient, ['markRead']);
    expect(calls).toHaveLength(1);
  });

  it('never shows AI content', async () => {
    const reminder = await renderThread(demoIds.thread('z-release'));
    const { aiSummary, checklist } = reminder.detail;
    expect(aiSummary?.length).toBeGreaterThan(0);
    expect(checklist.length).toBeGreaterThan(0);
    const shown = () => document.body.textContent;
    [aiSummary ?? '', ...checklist.map(({ text }) => text)].forEach((text) => {
      expect(shown()).not.toContain(text);
    });
    expect(screen.queryByRole('button', { name: /Zhrnúť/ })).toBeNull();

    const inbox = await findInbox(reminder, ({ replySuggestions }) => replySuggestions.length > 0);
    openThread(inbox.thread.id);
    await waitFor(() => {
      expect(layer().textContent).toContain(inbox.thread.subject.slice(-12));
    });
    inbox.replySuggestions.forEach(({ label, body }) => {
      expect(shown()).not.toContain(body);
      expect(screen.queryByRole('button', { name: label })).toBeNull();
    });
    [inbox.aiSummary, inbox.thread.aiOneLiner].forEach((text) => {
      expect(text === null || !shown().includes(text)).toBe(true);
    });
    expect(screen.queryByRole('button', { name: /Zhrnúť/ })).toBeNull();
  });

  describe('returns to the same list after an action', () => {
    const openFrom = async (thread: ThreadSummary) => {
      const row = rowOf(thread);
      pointerClick(row);
      await screen.findByRole('button', { name: /^Späť na / });
      await waitFor(() => {
        expect(barLabels().length).toBeGreaterThan(0);
      });
    };

    it.each(['Hotovo', 'Pripomenúť'])('%s in a split', async (label) => {
      const { base, client } = actionClient({ now });
      const splits = await base.listSplits();
      const jira = splits.find(({ name }) => name === 'Jira');
      expect(jira).toBeDefined();
      const { items } = await base.listThreads({ view: 'inbox', splitId: jira?.id });
      const thread = items[0] as ThreadSummary;
      expect(thread).toBeDefined();
      const { queryClient } = renderMobile({ client, now });
      fireEvent.click(await screen.findByRole('button', { name: /^Jira/ }));
      await expectRows(items);
      await openFrom(thread);
      tap(label);
      if (label === 'Pripomenúť') {
        expect(queryLayer()).not.toBeNull();
        const preset = remindPresets(NOW)[0];
        expect(preset).toBeDefined();
        tap(`${preset?.label ?? ''}, ${describeWhen(preset?.date ?? NOW, NOW).phrase}`);
      }
      expect(queryLayer()).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(useMobileUi.getState()).toMatchObject({
        tab: 'mail',
        view: 'inbox',
        splitId: jira?.id,
        opened: null,
      });
      expect(selectedSplits()).toEqual(['Jira']);
      expect(screen.getByRole('button', { name: UNDO })).toBeDefined();
      await expectRows(items.filter(({ id }) => id !== thread.id));
      await waitFor(() => {
        expect(queryClient.isMutating()).toBe(0);
      });
      tap(UNDO);
      await expectRows(items);
    });

    it.each(['reminders', 'done', 'archive'] as const)('return from %s', async (view) => {
      const { base, client, types } = actionClient({ now });
      const { items } = await base.listThreads({ view });
      const thread = items[0] as ThreadSummary;
      expect(thread).toBeDefined();
      const { queryClient } = renderMobile({ client, now });
      useMobileUi.getState().selectView(view);
      await expectRows(items);
      await openFrom(thread);
      tap('Vrátiť do Doručenej pošty');
      expect(queryLayer()).toBeNull();
      expect(useMobileUi.getState()).toMatchObject({ tab: 'mail', view, opened: null });
      await expectRowsWithout(items, thread);
      const sent = view === 'reminders' ? 'cancelReminder' : 'undone';
      const expected: ThreadAction['type'][] = thread.unread ? ['markRead', sent] : [sent];
      await expectFinished(queryClient, expected);
      expect(types()).toEqual(expected);
      expect((await base.getThread(thread.id)).thread.state).toBe('inbox');
      tap(UNDO);
      await expectRows(items);
    });
  });

  it('keeps the list mounted and goes back from the button and the left edge', async () => {
    const { base, client, types } = actionClient();
    const { items } = await base.listThreads({ view: 'inbox' });
    const thread = items.find(({ unread }) => !unread) as ThreadSummary;
    expect(thread).toBeDefined();
    renderMobile({ client });
    await expectRows(items);
    const list = listScroller();
    const row = rowOf(thread);
    list.scrollTop = 120;
    const ways = [
      () => {
        tap('Späť na Doručenú poštu');
      },
      () => {
        dragEdge(108);
      },
    ];
    for (const goBack of ways) {
      fireEvent.click(row);
      await within(layer()).findByRole('heading');
      expect(list.isConnected).toBe(true);
      expect(list.closest('[inert]')).not.toBeNull();
      expect(layer().closest('[inert]')).toBeNull();
      goBack();
      expect(queryLayer()).toBeNull();
      expect(listScroller()).toBe(list);
      expect(list.scrollTop).toBe(120);
      expect(list.closest('[inert]')).toBeNull();
      expect(rowOf(thread)).toBe(row);
      expect(surfaceOf(row).dataset.swipe).toBeUndefined();
    }
    expect(rows()).toHaveLength(items.length);
    expect(types()).toEqual([]);
    expect(document.querySelector('.m-toast')).toBeNull();
  });

  it('recovers when the thread cannot be loaded', async () => {
    const state = { fails: true };
    const source = actionClient();
    const found = await findInbox(source, ({ thread }) => !thread.unread);
    renderMobile({
      client: {
        ...source.client,
        getThread: (id) =>
          state.fails
            ? Promise.reject(new MailClientError({ code: 'internal', message: 'Nejde to' }))
            : source.base.getThread(id),
      },
    });
    openThread(found.thread.id);
    expect(await screen.findByText('Nejde to')).toBeDefined();
    expect(barLabels()).toEqual([]);
    tap('Späť na Doručenú poštu');
    expect(queryLayer()).toBeNull();
    openThread(found.thread.id);
    await screen.findByText('Nejde to');
    state.fails = false;
    tap('Skúsiť znova');
    const heading = await within(layer()).findByRole('heading');
    await waitFor(() => {
      expect(document.activeElement).toBe(heading);
    });
    expect(barLabels()).toEqual(['Hotovo', 'Pripomenúť', 'Odpovedať']);
    expect(screen.queryByText('Nejde to')).toBeNull();
  });
});

const expectRowsWithout = async (
  items: readonly ThreadSummary[],
  thread: ThreadSummary,
): Promise<void> => {
  const rest = items.filter(({ id }) => id !== thread.id);
  if (rest.length > 0) {
    await expectRows(rest);
    return;
  }
  await waitFor(() => {
    expect(rows()).toEqual([]);
  });
};
