import type { MailClient } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import { writeThreadToLists } from '@relay/client/react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { actionClient } from './support/action-client';
import { heldBy, hold } from './support/list-clients';
import { expectRows, rowSubjects, subjectsOf, tap } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { renderMobile } from './support/render-mobile';
import { rowOf, stubRowWidth, swipe } from './support/swipe';
import { UNDO } from './support/toasts';

type ListThreads = MailClient['listThreads'];

const renderSheet = async (wrap: (list: ListThreads) => ListThreads = (list) => list) => {
  const recorded = actionClient();
  const { base } = recorded;
  const { items } = await base.listThreads({ view: 'inbox' });
  const thread = items.find(({ unread }) => unread) ?? items[0];
  expect(thread?.unread).toBe(true);
  const id = thread?.id ?? demoIds.thread('');
  const listThreads = wrap((params) => base.listThreads(params));
  const { queryClient } = renderMobile({ client: { ...recorded.client, listThreads } });
  await expectRows(items);
  swipe(rowOf(thread), -200);
  expect(screen.getByRole('dialog', { name: 'Pripomenúť' })).toBeDefined();
  return { ...recorded, queryClient, items, thread, id };
};

const preset = (): HTMLElement => screen.getByRole('button', { name: /^Zajtra ráno/ });

const expectClosed = (calls: readonly unknown[]): void => {
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.querySelector('.m-toast')).toBeNull();
  expect(calls).toEqual([]);
};

describe('inbox reminder sheet', () => {
  beforeEach(stubRowWidth);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses the state from when the reminder is picked, not when the sheet opened', async () => {
    const { base, id, thread, items, queryClient } = await renderSheet();
    await act(() => base.applyThreadAction(id, { type: 'markRead' }));
    await waitFor(() => {
      expect(rowOf(thread).classList.contains('unread')).toBe(false);
    });
    fireEvent.click(preset());
    await expectFinished(queryClient, ['remind']);
    tap(UNDO);
    await expectFinished(queryClient, ['remind', 'cancelReminder']);
    await expectRows(items);
  });

  it('closes when the thread leaves the inbox and stays closed when it returns', async () => {
    const { base, id, items, thread, calls } = await renderSheet();
    await act(() => base.applyThreadAction(id, { type: 'done' }));
    await expectRows(items.filter((item) => item.id !== thread?.id));
    expectClosed(calls);
    await act(() => base.applyThreadAction(id, { type: 'undone' }));
    await expectRows(items);
    expectClosed(calls);
  });

  it('ignores a pick in the moment the thread leaves the inbox', async () => {
    const { thread, queryClient, calls } = await renderSheet();
    const choice = preset();
    act(() => {
      if (thread !== undefined) {
        writeThreadToLists(queryClient, { ...thread, state: 'done' });
      }
      choice.click();
    });
    await waitFor(() => {
      expectClosed(calls);
    });
    await expectFinished(queryClient, []);
  });

  it.each([
    [
      'account',
      () => {
        useMobileUi.getState().selectScope(demoIds.account('fl'));
      },
    ],
    [
      'split',
      () => {
        useMobileUi.getState().selectSplit(demoIds.split('jira'));
      },
    ],
    [
      'folder',
      () => {
        useMobileUi.getState().selectView('done');
      },
    ],
  ])('closes at once when another %s starts to load', async (_name, change) => {
    const gate = hold();
    const { calls } = await renderSheet((list) =>
      heldBy(
        gate,
        ({ view, accountId, splitId }) =>
          view !== 'inbox' || accountId !== undefined || splitId !== undefined,
      )(list),
    );
    act(change);
    expectClosed(calls);
    act(gate.release);
    await waitFor(() => {
      expect(document.querySelector('.m-row')).not.toBeNull();
    });
    expectClosed(calls);
  });

  it('closes in another loaded folder that also lists the thread', async () => {
    const { calls, items, thread } = await renderSheet(
      (list) => (params) => list(params.view === 'sent' ? { view: 'inbox' } : params),
    );
    const select = (view: 'inbox' | 'sent') => {
      act(() => {
        useMobileUi.getState().selectView(view);
      });
    };
    tap('Zavrieť');
    select('sent');
    await expectRows(items);
    expect(document.querySelectorAll('.m-swipe')).toHaveLength(0);
    select('inbox');
    await expectRows(items);
    swipe(rowOf(thread), -200);
    expect(preset()).toBeDefined();
    select('sent');
    expect(rowSubjects()).toEqual(subjectsOf(items));
    expectClosed(calls);
    expect(document.querySelectorAll('.m-swipe')).toHaveLength(0);
  });
});
