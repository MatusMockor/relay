import type { ThreadListParams } from '@relay/client';
import { queryKeys } from '@relay/client/react';
import type { ThreadPage, ThreadSummary } from '@relay/shared';
import type { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionClient } from './support/action-client';
import { advance, openReply, send, UNDO_MS, write } from './support/composer';
import { failingUntil, listClient, pagedBy } from './support/list-clients';
import { rows, rowSubjects, subjectOf, tap } from './support/mail-list';
import {
  expectFound,
  findThreads,
  isSearch,
  renderSearch,
  searchFor,
  searchPanel,
  searchParams,
  settle,
} from './support/search';
import { rowOf } from './support/swipe';
import { barLabels, closeThread, layer } from './support/thread-screen';
import { UNDO } from './support/toasts';

const open = async (thread: ThreadSummary | undefined): Promise<void> => {
  fireEvent.click(rowOf(thread));
  await settle();
  expect(within(layer()).getByRole('heading', { level: 1 })).toBeDefined();
};

const press = async (name: string | RegExp): Promise<void> => {
  fireEvent.click(screen.getByRole('button', { name }));
  await settle();
};

const isUnread = (thread: ThreadSummary | undefined): boolean =>
  rowOf(thread).classList.contains('unread');

const statesOf = (threads: readonly ThreadSummary[]) =>
  threads.map(({ id, state, markedDone }) => [id, state, markedDone === true]);

const mountedList = (queryClient: QueryClient, q: string): readonly ThreadSummary[] => {
  const queryKey = queryKeys.threadList({ ...searchParams(q), limit: 200 });
  const query = queryClient.getQueryCache().find<ThreadPage>({ queryKey });
  expect(query?.getObserversCount()).toBe(1);
  return query?.state.data?.items ?? [];
};

describe('search results', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('refreshes after Hotovo and after Späť', async () => {
    const { base, client, types } = actionClient();
    const found = await findThreads(base, 'web');
    const thread = found.find(({ state, unread }) => state === 'inbox' && unread);
    expect(thread).toBeDefined();
    const searches: ThreadListParams[] = [];
    const listThreads = (params: ThreadListParams) => {
      searches.push(...[params].filter(isSearch));
      return client.listThreads(params);
    };
    const { queryClient } = await renderSearch({ client: { ...client, listThreads } });
    await searchFor('web');
    expect(isUnread(thread)).toBe(true);
    const expectRefreshed = async (done: boolean) => {
      const current = await findThreads(base, 'web');
      const state = done ? 'done' : 'inbox';
      expect(statesOf(current)).toContainEqual([thread?.id, state, done]);
      expect(statesOf(mountedList(queryClient, 'web'))).toEqual(statesOf(current));
      expect(searches.length).toBeGreaterThan(0);
      expect(new Set(searches.map(({ q }) => q))).toEqual(new Set(['web']));
      searches.length = 0;
    };
    await expectRefreshed(false);

    await open(thread);
    expect(barLabels()).toEqual(['Hotovo', 'Pripomenúť', 'Odpovedať']);
    searches.length = 0;
    await press('Hotovo');
    await expectRefreshed(true);
    expectFound(await findThreads(base, 'web'));
    expect(isUnread(thread)).toBe(false);
    await open(thread);
    expect(barLabels()).toEqual(['Vrátiť do Doručenej pošty', 'Odpovedať']);
    act(closeThread);
    searches.length = 0;
    await press(UNDO);
    await expectRefreshed(false);
    expect(types()).toEqual(['markRead', 'done', 'undone']);
    await open(thread);
    expect(barLabels()).toEqual(['Hotovo', 'Pripomenúť', 'Odpovedať']);
  });

  it('shows a change that arrives while the results are visible', async () => {
    const { base, client } = actionClient();
    const thread = (await findThreads(base, 'web')).find(({ unread }) => unread);
    expect(thread).toBeDefined();
    await renderSearch({ client });
    await searchFor('web');
    expect(isUnread(thread)).toBe(true);
    const row = rowOf(thread);
    await act(() =>
      base.applyThreadAction(thread?.id ?? ('' as ThreadSummary['id']), { type: 'markRead' }),
    );
    await settle();
    expect(rowOf(thread)).toBe(row);
    expect(isUnread(thread)).toBe(false);
  });

  it('refreshes after a reply is sent and archived', async () => {
    const { base, client } = actionClient();
    const found = await findThreads(base, 'web');
    const thread = found.find(({ state }, index) => state === 'inbox' && index > 0);
    expect(thread).toBeDefined();
    await renderSearch({ client, undoSendMs: UNDO_MS });
    await searchFor('web');
    expectFound(found);
    await open(thread);
    openReply();
    write('Text', 'Vďaka, pozriem sa na to.');
    send();
    await advance(UNDO_MS);
    await settle();
    const after = await findThreads(base, 'web');
    expect(after[0]?.id).toBe(thread?.id);
    expectFound(after);
    await open(after[0]);
    expect(barLabels()).toEqual(['Vrátiť do Doručenej pošty', 'Odpovedať']);
  });

  it('shows an error with a retry', async () => {
    const gate = { open: false };
    const { base, client } = listClient(failingUntil(gate, 'Hľadanie zlyhalo', isSearch));
    await renderSearch({ client });
    await searchFor('web');
    await advance(5_000);
    expect(within(searchPanel()).getByRole('status').textContent).toBe('Hľadanie zlyhalo');
    gate.open = true;
    tap('Skúsiť znova');
    await settle();
    expectFound(await findThreads(base, 'web'));
  });

  it('loads more results and starts a new query without them', async () => {
    const { base, client, calls } = listClient(pagedBy(2, isSearch));
    const found = await findThreads(base, 'web');
    expect(found.length).toBeGreaterThan(4);
    await renderSearch({ client });
    await searchFor('web');
    expectFound(found.slice(0, 2));
    tap('Načítať ďalšie');
    await settle();
    expectFound(found.slice(0, 4));
    await searchFor('faktúra');
    expectFound(await findThreads(base, 'faktúra'));
    expect(calls.filter(isSearch).map(({ q, cursor }) => [q, cursor])).toEqual([
      ['web', undefined],
      ['web', '2'],
      ['faktúra', undefined],
    ]);
  });

  it('shows the last message time and no AI text', async () => {
    const { base, client } = listClient();
    const found = await findThreads(base, 'e');
    const reminder = found.find(({ state }) => state === 'reminder');
    expect(reminder?.remindAt).not.toBeNull();
    const summaries = found.flatMap(({ aiOneLiner }) => aiOneLiner ?? []);
    expect(summaries.length).toBeGreaterThan(0);
    await renderSearch({ client });
    await searchFor('e');
    expectFound(found);
    expect(rows().map((row) => row.querySelector('time')?.dateTime)).toEqual(
      found.map(({ lastMessageAt }) => lastMessageAt),
    );
    expect(rowSubjects()).toContain(subjectOf(reminder as ThreadSummary));
    summaries.forEach((summary) => {
      expect(searchPanel().textContent).not.toContain(summary);
    });
  });

  it('has no account control with one account', async () => {
    const { base } = listClient();
    const [only] = await base.listAccounts();
    expect(only).toBeDefined();
    const listAccounts = () => Promise.resolve(only === undefined ? [] : [only]);
    await renderSearch({ client: { ...base, listAccounts } });
    expect(within(searchPanel()).getByRole('heading', { level: 1 }).textContent).toBe('Hľadať');
    expect(within(searchPanel()).queryByRole('button', { name: /^Účet/ })).toBeNull();
  });
});
