import { sendQueue } from '@relay/client';
import type { MailView } from '@relay/client/mobile';
import { queryKeys } from '@relay/client/react';
import type { ThreadDetail } from '@relay/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { actionClient, failingOn } from './support/action-client';
import {
  advance,
  field,
  fillNewMail,
  openReply,
  queryEditor,
  renderCompose,
  renderReply,
  send,
  toastText,
  UNDO_MS,
  UNSENT,
  values,
  write,
} from './support/composer';
import { expectRows, tap } from './support/mail-list';
import { rowOf } from './support/swipe';
import {
  barLabels,
  closeThread,
  findInbox,
  layer,
  messages,
  openThread,
  queryLayer,
} from './support/thread-screen';
import { UNDO } from './support/toasts';

const REPLY = 'Pozriem sa na to zajtra';

describe('undoing and replying', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the starting state after undo, so emptied fields close without a question', async () => {
    await renderCompose();
    fillNewMail();
    vi.useFakeTimers();
    send();
    tap(UNDO);
    write('Komu', '');
    tap('Odstrániť príjemcu a@b.sk');
    write('Predmet', '');
    write('Text', '');
    tap('Zavrieť');
    expect(queryEditor()).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('reopens the thread of an undone reply with its origin, then the editor', async () => {
    const { thread } = await findInbox(actionClient(), () => true);
    const { calls, sent, queryClient } = await renderReply(thread.id, { origin: 'tasks' });
    openReply();
    write('Text', 'Pozriem sa na to');
    const before = values();
    vi.useFakeTimers();
    send();
    expect(queryLayer()).toBeNull();
    expect(useMobileUi.getState().opened).toBeNull();
    queryClient.removeQueries({ queryKey: queryKeys.thread(thread.id) });
    tap(UNDO);
    expect(within(layer()).queryByRole('heading')).toBeNull();
    expect(useMobileUi.getState()).toMatchObject({
      tab: 'tasks',
      opened: { threadId: thread.id, origin: 'tasks' },
    });
    expect(layer().hasAttribute('inert')).toBe(true);
    expect(values()).toEqual(before);
    await advance(100);
    expect(within(layer()).getByRole('heading')).toBeDefined();
    expect(document.activeElement).toBe(field('Text'));
    await advance(UNDO_MS);
    expect(sent).toEqual([]);
    expect(calls.map(({ action }) => action.type)).not.toContain('archive');
    tap('Zavrieť');
    tap('Zahodiť');
    expect(screen.getByRole('button', { name: 'Späť na Úlohy' })).toBeDefined();
  });

  it('keeps the thread and refreshes every loaded view when only archiving fails', async () => {
    const { thread } = await findInbox(actionClient(), (detail) => !detail.thread.unread);
    const { base, calls, sent, queryClient } = await renderReply(thread.id, {
      intercept: failingOn('archive', 'Archív nejde'),
      wrap: (client) => ({
        ...client,
        getThread: async (id) => structuredClone(await client.getThread(id)),
      }),
    });
    const show = (view: MailView) => {
      act(() => {
        useMobileUi.getState().selectView(view);
      });
    };
    const before = structuredClone((await base.listThreads({ view: 'sent', limit: 200 })).items);
    expect(before.map(({ id }) => id)).not.toContain(thread.id);
    const taskKey = queryKeys.tasks({});
    await queryClient.fetchQuery({ queryKey: taskKey, queryFn: () => base.listTasks({}) });
    show('sent');
    await expectRows(before);
    show('inbox');
    await expectRows((await base.listThreads({ view: 'inbox' })).items);
    openReply();
    write('Text', REPLY);
    vi.useFakeTimers();
    send();
    openThread(thread.id);
    expect(layer().textContent).toContain(thread.subject.slice(-12));
    expect(layer().textContent).not.toContain(REPLY);
    expect(queryClient.getQueryState(taskKey)?.isInvalidated).toBe(false);
    await advance(UNDO_MS);
    await advance(100);

    expect(messages().at(-1)?.textContent).toContain(REPLY);
    expect(barLabels()).toEqual(['Hotovo', 'Pripomenúť', 'Odpovedať']);
    const cached = queryClient.getQueryData<ThreadDetail>(queryKeys.thread(thread.id));
    expect(cached?.thread).toMatchObject({ state: 'inbox', remindAt: thread.remindAt });
    expect(cached?.messages.filter(({ textBody }) => textBody === REPLY)).toHaveLength(1);
    expect(queryClient.getQueryState(taskKey)?.isInvalidated).toBe(true);
    closeThread();
    expect(rowOf(cached?.thread).textContent).toContain(REPLY);
    show('sent');
    await advance(100);
    expect(rowOf(cached?.thread).textContent).toContain(REPLY);

    expect((await base.getThread(thread.id)).thread.state).toBe('inbox');
    expect(toastText()).toBeNull();
    expect(screen.queryByRole('button', UNSENT)).toBeNull();
    await act(() => sendQueue.flushAll());
    await advance(UNDO_MS);
    expect(sent).toHaveLength(1);
    expect(calls.filter(({ action }) => action.type === 'archive')).toHaveLength(1);
    expect(toastText()).toBeNull();
  });

  it('shows the sent reply in the thread that was opened again', async () => {
    const { thread } = await findInbox(actionClient(), () => true);
    await renderReply(thread.id, { undoSendMs: 50 });
    openReply();
    write('Text', 'Toto je moja odpoveď');
    send();
    act(() => {
      useMobileUi.getState().openThread(thread.id, 'mail');
    });
    await waitFor(() => {
      expect(layer().textContent).toContain('Toto je moja odpoveď');
    });
  });
});
