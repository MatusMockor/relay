import type { MailActions } from '@relay/client/react';
import type { ThreadSummary } from '@relay/shared';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../src/composition/AppProviders';
import { useMobileMailActions } from '../src/mail/actions/use-mobile-mail-actions';
import { toastStore } from '../src/state/toast-store';
import { type ActionClientOptions, actionClient, failingOn } from './support/action-client';
import { hold } from './support/list-clients';
import { expectRows, tap } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { renderMobile, testDependencies, testQueryClient } from './support/render-mobile';
import { rowOf, stubRowWidth, swipe } from './support/swipe';
import { latestToast, toastText, UNDO } from './support/toasts';

const NOW = new Date(2026, 10, 30, 10, 15);
const LATER = new Date(2026, 11, 1, 8);
const now = () => NOW;

const renderInbox = async (options: ActionClientOptions = {}) => {
  const recorded = actionClient(options);
  const { items } = await recorded.base.listThreads({ view: 'inbox' });
  const thread = items.find(({ unread }) => unread);
  expect(thread).toBeDefined();
  const { queryClient } = renderMobile({ client: recorded.client });
  await expectRows(items);
  return {
    ...recorded,
    queryClient,
    items,
    thread,
    rest: items.filter(({ id }) => id !== thread?.id),
  };
};

const renderActions = (options: ActionClientOptions = {}) => {
  const clock = options.now ?? now;
  const recorded = actionClient({ ...options, now: clock });
  const dependencies = testDependencies({ client: recorded.client, now: clock });
  const queryClient = testQueryClient();
  const hook = renderHook(useMobileMailActions, {
    wrapper: ({ children }: { readonly children: ReactNode }) => (
      <AppProviders dependencies={dependencies} queryClient={queryClient}>
        {children}
      </AppProviders>
    ),
  });
  const run = (work: (actions: MailActions) => void) => {
    act(() => {
      work(hook.result.current);
    });
  };
  const stored = async ({ id }: ThreadSummary) => (await recorded.base.getThread(id)).thread;
  return { ...recorded, ...hook, queryClient, run, stored };
};

const first = async (
  { listThreads }: Pick<ReturnType<typeof actionClient>['base'], 'listThreads'>,
  view: 'inbox' | 'done' | 'archive' | 'reminders',
): Promise<ThreadSummary> => {
  const thread = (await listThreads({ view })).items[0];
  expect(thread).toBeDefined();
  return thread as ThreadSummary;
};

const undo = (): void => {
  const toast = latestToast();
  expect(toast?.action?.label).toBe('Späť');
  act(() => {
    toastStore.runAction(toast?.id ?? 0);
  });
};

describe('mail undo', () => {
  beforeEach(stubRowWidth);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('brings the thread back without Späť when the action fails', async () => {
    const { thread, items, base, types } = await renderInbox({
      intercept: failingOn('done', 'Server neodpovedá'),
    });
    swipe(rowOf(thread), 200);
    expect(await screen.findByText('Server neodpovedá')).toBeDefined();
    expect(screen.queryByRole('button', { name: UNDO })).toBeNull();
    await expectRows(items);
    expect((await base.listThreads({ view: 'inbox' })).items).toEqual(items);
    expect(types()).toEqual(['done']);
  });

  it('drops a pending Späť when the action fails', async () => {
    const gate = hold();
    const { thread, items, rest, types, queryClient } = await renderInbox({
      intercept: async (action) => {
        await gate.released;
        return failingOn('done', 'Server neodpovedá')(action);
      },
    });
    swipe(rowOf(thread), 200);
    await expectRows(rest);
    tap(UNDO);
    act(gate.release);
    expect(await screen.findByText('Server neodpovedá')).toBeDefined();
    await expectRows(items);
    await expectFinished(queryClient, ['done']);
    expect(types()).toEqual(['done']);
  });

  it('shows the error and skips markUnread when the undo fails', async () => {
    const { thread, rest, types, base, queryClient } = await renderInbox({
      intercept: failingOn('undone', 'Vrátenie zlyhalo'),
    });
    swipe(rowOf(thread), 200);
    await expectRows(rest);
    tap(UNDO);
    expect(await screen.findByText('Vrátenie zlyhalo')).toBeDefined();
    await expectFinished(queryClient, ['done', 'undone']);
    expect(types()).toEqual(['done', 'undone']);
    await expectRows(rest);
    expect((await base.listThreads({ view: 'done' })).items.map(({ id }) => id)).toContain(
      thread?.id,
    );
  });

  it('starts the same action only once while it runs', async () => {
    const gate = hold();
    const { base, run, types, queryClient } = renderActions({ intercept: () => gate.released });
    const thread = await first(base, 'inbox');
    run(({ done }) => {
      done(thread);
      done(thread);
    });
    const toasts = toastStore.toasts();
    expect(toasts).toHaveLength(1);
    run(({ done }) => {
      done(thread);
    });
    expect(toastStore.toasts()).toBe(toasts);
    act(gate.release);
    await expectFinished(queryClient, ['done']);
    expect(types()).toEqual(['done']);
  });

  it('allows the same action again after the first one finishes', async () => {
    const { base, run, types, stored, queryClient } = renderActions();
    const thread = await first(base, 'inbox');
    run(({ done }) => {
      done(thread);
    });
    await expectFinished(queryClient, ['done']);
    await base.applyThreadAction(thread.id, { type: 'undone' });
    run(({ done }) => {
      done(thread);
    });
    await expectFinished(queryClient, ['done', 'done']);
    expect(types()).toEqual(['done', 'done']);
    expect((await stored(thread)).state).toBe('done');
  });

  it('never lets a pending Späť undo a newer action', async () => {
    const gate = hold();
    const { base, run, types, stored, queryClient } = renderActions({
      intercept: () => gate.released,
    });
    const thread = await first(base, 'inbox');
    run(({ done }) => {
      done(thread);
    });
    undo();
    run(({ remind }) => {
      remind(thread, LATER);
    });
    act(gate.release);
    await expectFinished(queryClient, ['done', 'remind']);
    expect(types()).toEqual(['done', 'remind']);
    expect(await stored(thread)).toMatchObject({
      state: 'reminder',
      remindAt: LATER.toISOString(),
    });
  });

  it('repeats an action after its Späť', async () => {
    const gate = hold();
    const { base, run, types, stored, queryClient } = renderActions({
      intercept: () => gate.released,
    });
    const thread = await first(base, 'inbox');
    run(({ done }) => {
      done(thread);
    });
    undo();
    run(({ done }) => {
      done(thread);
    });
    act(gate.release);
    await expectFinished(queryClient, ['done', 'done']);
    expect(types()).toEqual(['done', 'done']);
    expect((await stored(thread)).state).toBe('done');
  });

  it('keeps working after its component unmounts', async () => {
    const { base, run, types, stored, unmount, queryClient } = renderActions();
    const thread = (await base.listThreads({ view: 'inbox' })).items.find(({ unread }) => unread);
    expect(thread).toBeDefined();
    run(({ done }) => {
      done(thread as ThreadSummary);
    });
    unmount();
    undo();
    await waitFor(() => {
      expect(types()).toEqual(['done', 'undone', 'markUnread']);
    });
    await expectFinished(queryClient, ['done', 'undone', 'markUnread']);
    expect(await stored(thread as ThreadSummary)).toMatchObject({ state: 'inbox', unread: true });
  });

  it.each(['done', 'archive', 'reminders'] as const)(
    'returns a thread from %s to the inbox and back',
    async (view) => {
      const { base, run, stored } = renderActions();
      const inbox = await first(base, 'inbox');
      await base.applyThreadAction(
        inbox.id,
        view === 'reminders'
          ? { type: 'remind', at: LATER.toISOString() }
          : { type: view === 'done' ? 'done' : 'archive' },
      );
      const before = await stored(inbox);
      expect(before.state).not.toBe('inbox');
      run(({ returnToInbox }) => {
        returnToInbox(before);
      });
      expect(toastText()).toBe('Vrátené do Doručenej pošty');
      await waitFor(async () => {
        expect((await stored(inbox)).state).toBe('inbox');
      });
      undo();
      await waitFor(async () => {
        expect(await stored(inbox)).toEqual(before);
      });
    },
  );

  it('offers no Späť for a reminder whose time has passed', async () => {
    const { base, run, types, queryClient } = renderActions();
    const inbox = await first(base, 'inbox');
    const past = new Date(NOW.getTime() - 60_000).toISOString();
    const action = { label: 'Späť', about: 'Hotovo', run: () => undefined };
    toastStore.show('Hotovo', { key: inbox.id, action });
    run(({ returnToInbox }) => {
      returnToInbox({ ...inbox, state: 'reminder', remindAt: past });
    });
    expect(toastStore.toasts()).toMatchObject([
      { message: 'Vrátené do Doručenej pošty', action: null },
    ]);
    await expectFinished(queryClient, ['cancelReminder']);
    expect(types()).toEqual(['cancelReminder']);
  });

  it.each(['before', 'after'])(
    'keeps the mail in the inbox when the reminder passes %s Späť is tapped',
    async (moment) => {
      const gate = hold();
      const time = { now: NOW };
      const { base, run, stored, queryClient } = renderActions({
        now: () => time.now,
        intercept: () => gate.released,
      });
      const inbox = await first(base, 'inbox');
      const at = new Date(NOW.getTime() + 60_000).toISOString();
      await base.applyThreadAction(inbox.id, { type: 'remind', at });
      const before = await stored(inbox);
      run(({ returnToInbox }) => {
        returnToInbox(before);
      });
      if (moment === 'after') {
        undo();
      }
      time.now = new Date(at);
      if (moment === 'before') {
        undo();
      }
      act(gate.release);
      await waitFor(() => {
        expect(toastText()).toBe('Čas pripomienky už uplynul, mail zostal v Doručenej pošte');
      });
      expect(latestToast()?.action).toBeNull();
      await expectFinished(queryClient, ['cancelReminder']);
      expect(await stored(inbox)).toMatchObject({ state: 'inbox', remindAt: null });
    },
  );
});
