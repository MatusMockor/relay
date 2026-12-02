import { queryKeys } from '@relay/client/react';
import type { ThreadAction, ThreadDetail } from '@relay/shared';
import { MailClientError } from '@relay/client';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionClient } from './support/action-client';
import { advanceTapClock, freezeTapClock } from './support/frozen-clock';
import { hold } from './support/list-clients';
import { expectRows, tap } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { pointerClick } from './support/swipe';
import { barLabels, findInbox, layer, queryLayer, renderThread } from './support/thread-screen';
import { UNDO } from './support/toasts';

const inboxThread = (unread: boolean) =>
  findInbox(actionClient(), (detail) => detail.thread.unread === unread);

const toastText = (): string | undefined =>
  document.querySelector('.m-toast span')?.textContent ?? undefined;

describe('thread actions on the screen', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('acts once on a double tap', async () => {
    const { thread } = await inboxThread(false);
    const { queryClient, types } = await renderThread(thread.id);
    const done = screen.getByRole('button', { name: 'Hotovo' });
    act(() => {
      done.click();
      done.click();
    });
    expect(queryLayer()).toBeNull();
    await expectFinished(queryClient, ['done']);
    expect(types()).toEqual(['done']);
  });

  it('ignores an action that the thread no longer allows', async () => {
    const { queryClient, detail, calls } = await renderFirst();
    const key = queryKeys.thread(detail.thread.id);
    const done = screen.getByRole('button', { name: 'Hotovo' });
    queryClient.setQueryData<ThreadDetail>(key, {
      ...detail,
      thread: { ...detail.thread, state: 'reminder' },
    });
    expect(done.isConnected).toBe(true);
    pointerClick(done);
    expect(queryLayer()).not.toBeNull();
    expect(toastText()).toBeUndefined();
    await waitFor(() => {
      expect(barLabels()).toEqual(['Vrátiť do Doručenej pošty', 'Odpovedať']);
    });
    expect(calls).toEqual([]);
  });

  it('keeps the second tap away from the screen below, but not from Späť', async () => {
    const { thread } = await inboxThread(false);
    const { queryClient } = await renderThread(thread.id);
    freezeTapClock();
    tap('Hotovo');
    const tasks = screen.getByRole('tab', { name: 'Úlohy' });
    advanceTapClock(349);
    fireEvent.click(tasks, { detail: 1 });
    expect(tasks.getAttribute('aria-selected')).toBe('false');
    tap(UNDO);
    await expectFinished(queryClient, ['done', 'undone']);
    fireEvent.click(tasks, { detail: 0 });
    expect(tasks.getAttribute('aria-selected')).toBe('true');
    const mail = screen.getByRole('tab', { name: 'Pošta' });
    fireEvent.click(mail, { detail: 1 });
    expect(tasks.getAttribute('aria-selected')).toBe('true');
    advanceTapClock(1);
    fireEvent.click(mail, { detail: 1 });
    expect(tasks.getAttribute('aria-selected')).toBe('false');
  });

  it('follows the thread when it changes or leaves its list', async () => {
    const { base, detail } = await renderFirst();
    const change = async (action: ThreadAction, labels: readonly string[]) => {
      await act(async () => {
        await base.applyThreadAction(detail.thread.id, action);
      });
      await waitFor(() => {
        expect(barLabels()).toEqual(labels);
      });
      expect(queryLayer()).not.toBeNull();
    };
    await change({ type: 'done' }, ['Vrátiť do Doručenej pošty', 'Odpovedať']);
    await change({ type: 'undone' }, ['Hotovo', 'Pripomenúť', 'Odpovedať']);
    const at = new Date(Date.now() + 86_400_000).toISOString();
    await change({ type: 'remind', at }, ['Vrátiť do Doručenej pošty', 'Odpovedať']);
    expect(layer().querySelector('.m-thread-meta')?.textContent).toContain('pripomenie sa zajtra');
    await change({ type: 'trash' }, []);
    expect(layer().querySelector('.m-thread-actions')).toBeNull();
    expect(layer().querySelector('.m-thread-meta')?.textContent).toContain('v koši');
  });

  it('closes the reminder sheet when the thread leaves the inbox and keeps it closed', async () => {
    const { base, detail, calls } = await renderFirst();
    tap('Pripomenúť');
    expect(screen.getByRole('dialog', { name: 'Pripomenúť' })).toBeDefined();
    expect(layer().closest('[inert]')).not.toBeNull();
    for (const type of ['done', 'undone'] as const) {
      await act(async () => {
        await base.applyThreadAction(detail.thread.id, { type });
      });
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });
    }
    expect(layer().closest('[inert]')).toBeNull();
    expect(calls).toEqual([]);
    expect(toastText()).toBeUndefined();
  });

  it('keeps the thread open when the reminder sheet is closed without a choice', async () => {
    const { calls } = await renderFirst();
    tap('Pripomenúť');
    tap('Zavrieť');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Pripomenúť' }));
    expect(calls).toEqual([]);
  });

  it('offers only the reply when the thread is only own messages', async () => {
    const { base, detail } = await renderFirst({
      wrap: (client) => ({
        ...client,
        getThread: async (id) => {
          const loaded = await client.getThread(id);
          const [own] = await client.listAccounts();
          const from = { name: null, email: (own?.email ?? '').toUpperCase() };
          return { ...loaded, messages: loaded.messages.map((m) => ({ ...m, from })) };
        },
      }),
    });
    expect((await base.getThread(detail.thread.id)).thread.state).toBe('inbox');
    await waitFor(() => {
      expect(layer().textContent).toContain('Ty');
    });
    expect(barLabels()).toEqual(['Odpovedať']);
  });

  it('waits for the accounts before it offers actions', async () => {
    const gate = hold();
    await renderFirst({
      wrap: (client) => ({
        ...client,
        listAccounts: async () => {
          await gate.released;
          return client.listAccounts();
        },
      }),
    });
    expect(barLabels()).toEqual([]);
    gate.release();
    await waitFor(() => {
      expect(barLabels()).toEqual(['Hotovo', 'Pripomenúť', 'Odpovedať']);
    });
  });
});

describe('accounts that cannot be loaded', () => {
  it('shows the mail without any action', async () => {
    const asked: number[] = [];
    const { detail, queryClient } = await renderFirst({
      wrap: (client) => ({
        ...client,
        listAccounts: () => {
          asked.push(asked.length);
          return Promise.reject(new Error('Účty sa nenačítali'));
        },
      }),
    });
    await waitFor(() => {
      expect(queryClient.getQueryState(queryKeys.accounts())?.status).toBe('error');
    });
    expect(asked).toHaveLength(2);
    expect(layer().textContent).toContain(detail.messages.at(-1)?.snippet.slice(0, 20));
    expect(layer().querySelector('article')).not.toBeNull();
    expect(barLabels()).toEqual([]);
  });
});

describe('missing thread', () => {
  it('replaces the content, offers a retry and lets the reader go back', async () => {
    const state = { missing: false };
    const { queryClient, base, detail } = await renderFirst({
      wrap: (client) => ({
        ...client,
        getThread: (id) =>
          state.missing
            ? Promise.reject(
                new MailClientError({ code: 'not_found', message: 'Konverzácia neexistuje' }),
              )
            : client.getThread(id),
      }),
    });
    const refresh = () =>
      act(() => queryClient.invalidateQueries({ queryKey: ['mail', 'threads', 'detail'] }));
    state.missing = true;
    await refresh();
    expect(await screen.findByText('Konverzácia neexistuje')).toBeDefined();
    expect(within(layer()).queryByRole('heading')).toBeNull();
    expect(barLabels()).toEqual([]);
    state.missing = false;
    tap('Skúsiť znova');
    expect(await within(layer()).findByRole('heading')).toBeDefined();
    expect(barLabels()).toEqual(['Hotovo', 'Pripomenúť', 'Odpovedať']);
    expect(screen.queryByText('Konverzácia neexistuje')).toBeNull();
    tap('Späť na Doručenú poštu');
    expect(queryLayer()).toBeNull();
    expect(detail.thread.state).toBe('inbox');
    await expectRows((await base.listThreads({ view: 'inbox' })).items);
  });
});

const renderFirst = async (options: Parameters<typeof renderThread>[1] = {}) =>
  renderThread((await inboxThread(false)).thread.id, options);
