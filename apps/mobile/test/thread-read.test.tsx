import type { MailClient } from '@relay/client';
import { findCachedThread, queryKeys } from '@relay/client/react';
import type { ThreadDetail, ThreadSummary } from '@relay/shared';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { describe, expect, it } from 'vitest';
import { AppProviders } from '../src/composition/AppProviders';
import { MobileShell } from '../src/shell/MobileShell';
import { type ActionClientOptions, actionClient, failingOn } from './support/action-client';
import { type Hold, hold } from './support/list-clients';
import { expectRows, tap } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { renderMobile, testDependencies, testQueryClient } from './support/render-mobile';
import { pointerClick } from './support/swipe';
import {
  barLabels,
  closeThread,
  findInbox,
  layer,
  openThread,
  queryLayer,
  renderThread,
} from './support/thread-screen';
import { UNDO } from './support/toasts';

const inboxThread = (unread: boolean) =>
  findInbox(actionClient(), (detail) => detail.thread.unread === unread);

const toastText = (): string | undefined =>
  document.querySelector('.m-toast span')?.textContent ?? undefined;

const heldLoad =
  ({ released }: Hold) =>
  (client: MailClient): MailClient => ({
    ...client,
    getThread: async (id) => {
      await released;
      return client.getThread(id);
    },
  });

const STALE = { updatedAt: 1 };

describe('marking a thread read', () => {
  it('sends it once in StrictMode when the unread thread is already cached', async () => {
    const { client, base, types } = actionClient();
    const detail = await findInbox({ base }, ({ thread }) => thread.unread);
    const queryClient = testQueryClient();
    queryClient.setQueryData<ThreadDetail>(queryKeys.thread(detail.thread.id), detail);
    render(
      <StrictMode>
        <AppProviders dependencies={testDependencies({ client })} queryClient={queryClient}>
          <MobileShell />
        </AppProviders>
      </StrictMode>,
    );
    openThread(detail.thread.id);
    await expectFinished(queryClient, ['markRead']);
    expect(types()).toEqual(['markRead']);
  });

  it('marks a thread that became unread again after it is reopened, not before', async () => {
    const { thread } = await inboxThread(true);
    const { base, queryClient, types } = await renderThread(thread.id);
    await expectFinished(queryClient, ['markRead']);
    await act(async () => {
      await base.applyThreadAction(thread.id, { type: 'markUnread' });
    });
    await expectFinished(queryClient, ['markRead']);
    closeThread();
    openThread(thread.id);
    await expectFinished(queryClient, ['markRead', 'markRead']);
    expect(types()).toEqual(['markRead', 'markRead']);
  });

  it('shows an error but keeps the thread usable, without trying again', async () => {
    const { thread } = await inboxThread(true);
    const { queryClient, types } = await renderThread(thread.id, {
      intercept: failingOn('markRead', 'Neoznačené'),
    });
    await expectFinished(queryClient, ['markRead']);
    expect(toastText()).toBe('Neoznačené');
    expect(barLabels()).toEqual(['Hotovo', 'Pripomenúť', 'Odpovedať']);
    await expectFinished(queryClient, ['markRead']);
    expect(types()).toEqual(['markRead']);
  });

  it('keeps a thread read when its action is undone', async () => {
    const { thread } = await inboxThread(true);
    const { base, queryClient } = await renderThread(thread.id);
    await expectFinished(queryClient, ['markRead']);
    tap('Hotovo');
    tap(UNDO);
    await expectFinished(queryClient, ['markRead', 'done', 'undone']);
    expect((await base.getThread(thread.id)).thread).toMatchObject({
      state: 'inbox',
      unread: false,
    });
  });
});

describe('what is known when the thread opens', () => {
  const renderKnown = async (
    unread: boolean,
    wrap: (client: MailClient) => MailClient,
    options: ActionClientOptions = {},
  ) => {
    const recorded = actionClient(options);
    const found = await findInbox(recorded, ({ thread }) => thread.unread === unread);
    const { items } = await recorded.base.listThreads({ view: 'inbox' });
    const mobile = renderMobile({ client: wrap(recorded.client) });
    await expectRows(items);
    return { ...recorded, ...mobile, detail: structuredClone(found), id: found.thread.id, items };
  };

  it('uses the unread list row at once, and the mail still loads while it is being sent', async () => {
    const load = hold();
    const send = hold();
    const { id, queryClient, types, detail } = await renderKnown(true, heldLoad(load), {
      intercept: () => send.released,
    });
    openThread(id);
    await waitFor(() => {
      expect(types()).toEqual(['markRead']);
    });
    expect(within(layer()).queryByRole('heading')).toBeNull();
    load.release();
    expect(await within(layer()).findByRole('heading')).toBeDefined();
    expect(layer().textContent).toContain(detail.messages.at(-1)?.snippet.slice(0, 20));
    expect(queryClient.isMutating()).toBe(1);
    send.release();
    await expectFinished(queryClient, ['markRead']);
    expect(types()).toEqual(['markRead']);
  });

  it('uses the unread cached detail at once, without waiting for the refresh', async () => {
    const load = hold();
    const { id, queryClient, types, detail } = await renderKnown(false, heldLoad(load));
    const cached = { ...detail, thread: { ...detail.thread, unread: true } };
    expect(findCachedThread(queryClient, id)?.unread).toBe(false);
    queryClient.setQueryData<ThreadDetail>(queryKeys.thread(id), cached, STALE);
    openThread(id);
    await waitFor(() => {
      expect(types()).toEqual(['markRead']);
    });
    expect(within(layer()).getByRole('heading')).toBeDefined();
    load.release();
    await expectFinished(queryClient, ['markRead']);
  });

  it('marks it after the refresh when only the refresh says it is unread', async () => {
    const load = hold();
    const { base, id, queryClient, types, detail } = await renderKnown(false, (client) => ({
      ...heldLoad(load)(client),
      subscribe: () => () => undefined,
    }));
    queryClient.setQueryData<ThreadDetail>(queryKeys.thread(id), detail, STALE);
    await base.applyThreadAction(id, { type: 'markUnread' });
    openThread(id);
    expect(await within(layer()).findByRole('heading')).toBeDefined();
    expect(queryClient.isFetching({ queryKey: queryKeys.thread(id) })).toBe(1);
    expect(types()).toEqual([]);
    load.release();
    await expectFinished(queryClient, ['markRead']);
    expect(types()).toEqual(['markRead']);
  });

  it('is sent even if the thread is closed at once', async () => {
    const load = hold();
    const { id, queryClient, types } = await renderKnown(true, heldLoad(load));
    openThread(id);
    closeThread();
    expect(queryLayer()).toBeNull();
    await expectFinished(queryClient, ['markRead']);
    expect(types()).toEqual(['markRead']);
    load.release();
  });

  it.each(['cached', 'loaded'])(
    'goes before an immediate Hotovo, and Späť keeps a %s thread read',
    async (source) => {
      const send = hold();
      const { base, id, queryClient, types, detail, items } = await renderKnown(
        true,
        (client) => client,
        { intercept: ({ type }) => (type === 'markRead' ? send.released : Promise.resolve()) },
      );
      if (source === 'cached') {
        queryClient.setQueryData<ThreadDetail>(queryKeys.thread(id), detail, STALE);
      }
      openThread(id);
      pointerClick(await screen.findByRole('button', { name: 'Hotovo' }));
      expect(queryLayer()).toBeNull();
      tap(UNDO);
      send.release();
      await expectFinished(queryClient, ['markRead', 'done', 'undone']);
      expect(types()).toEqual(['markRead', 'done', 'undone']);
      const restored: ThreadSummary = (await base.getThread(id)).thread;
      expect(restored).toMatchObject({ state: 'inbox', unread: false });
      await expectRows(items);
    },
  );
});
