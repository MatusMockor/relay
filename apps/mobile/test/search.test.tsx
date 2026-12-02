import type { ThreadListParams } from '@relay/client';
import type { ServerSearchRequest, ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { actionClient } from './support/action-client';
import { listClient } from './support/list-clients';
import { listScroller, rows, tap } from './support/mail-list';
import {
  expectFound,
  findThreads,
  isEverywhere,
  isSearch,
  NOTHING_FOUND,
  renderSearch,
  searchField,
  searchFor,
  searchParams,
  searchPanel,
  settle,
} from './support/search';
import {
  AT_REST,
  moveBy,
  pointerClick,
  press,
  release,
  rowOf,
  stubRowWidth,
  swipeLook,
} from './support/swipe';
import { barLabels, layer, queryLayer } from './support/thread-screen';

const idsOf = (threads: readonly ThreadSummary[]) => threads.map(({ id }) => id);

describe('search', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('searches every folder in the selected account', async () => {
    const { base, client, calls } = listClient();
    const everywhere = await findThreads(base, 'faktúra');
    const archive = idsOf((await base.listThreads({ view: 'archive' })).items);
    const archived = everywhere.find(({ id }) => archive.includes(id));
    expect(archived).toBeDefined();
    expect(new Set(everywhere.map(({ state }) => state)).size).toBeGreaterThan(1);
    expect(new Set(everywhere.map(({ accountId }) => accountId)).size).toBeGreaterThan(1);
    const account = (await base.listAccounts()).find(({ id }) => id === archived?.accountId);

    await renderSearch({ client });
    await searchFor('faktúra');
    expectFound(everywhere);
    tap('Účet: Všetky účty');
    tap(new RegExp(`^${account?.displayName ?? ''}`));
    await settle();

    const own = await findThreads(base, 'faktúra', account?.id);
    expect(own.length).toBeLessThan(everywhere.length);
    expect(idsOf(own)).toContain(archived?.id);
    expectFound(own);
    expect(searchField().value).toBe('faktúra');
    expect(calls.filter(isSearch)).toEqual([
      { ...searchParams('faktúra'), limit: 200 },
      { ...searchParams('faktúra', account?.id), limit: 200 },
    ]);
  });

  it('starts empty and explains no results', async () => {
    stubRowWidth();
    const listed = listClient();
    const recorded = actionClient();
    const { calls } = listed;
    const serverSearches: ServerSearchRequest[] = [];
    const searchServer = (request: ServerSearchRequest) => {
      serverSearches.push(request);
      return recorded.client.searchServer(request);
    };
    const client = {
      ...recorded.client,
      listThreads: (params: ThreadListParams) => listed.client.listThreads(params),
      searchServer,
    };
    await renderSearch({ client });
    expect(searchField().value).toBe('');
    expect(rows()).toEqual([]);
    expect(within(searchPanel()).queryByRole('status')).toBeNull();
    for (const blank of [' ', '', '\t  ', '']) {
      await searchFor(blank);
      expect(within(searchPanel()).queryByRole('status')).toBeNull();
    }
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.filter(isEverywhere)).toEqual([]);
    expect(calls.filter(isSearch)).toEqual([]);

    await searchFor('vianoce');
    expect(within(searchPanel()).getByRole('status').textContent).toBe(NOTHING_FOUND);
    expect(calls.filter(isEverywhere)).toEqual([{ ...searchParams('vianoce'), limit: 200 }]);

    await searchFor('web');
    const found = await findThreads(listed.base, 'web');
    expectFound(found);
    const row = rowOf(found.find(({ state }) => state === 'inbox'));
    [200, -200].forEach((dx) => {
      press(row);
      moveBy(row, dx);
      expect(swipeLook(row)).toEqual(AT_REST);
      release(row);
    });
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(recorded.calls).toEqual([]);
    expectFound(found);
    expect(searchPanel().querySelector('.m-swipe, .m-row-action')).toBeNull();
    expect(within(searchPanel()).getAllByRole('button')).toEqual([
      screen.getByRole('button', { name: 'Účet: Všetky účty' }),
      screen.getByRole('button', { name: 'Vymazať hľadanie' }),
      ...rows(),
    ]);
    expect(searchPanel().querySelectorAll('input, select, textarea, a, form')).toHaveLength(1);
    expect(calls.filter(isEverywhere).map(({ q }) => q)).toEqual(['vianoce', 'web']);
    expect(serverSearches).toEqual([]);
    expect(searchPanel().textContent).not.toMatch(/filter|posledné|na serveri/i);
  });

  it('opens a result with actions for its state', async () => {
    const { base, client } = actionClient();
    const done = idsOf((await base.listThreads({ view: 'done' })).items);
    const found = await findThreads(base, 'e');
    const thread = found.find(({ id }) => done.includes(id));
    expect(thread).toBeDefined();
    await renderSearch({ client });
    await searchFor('e');
    expectFound(found);
    const list = listScroller();
    const row = rowOf(thread);
    list.scrollTop = 240;

    fireEvent.pointerDown(row);
    pointerClick(row);
    vi.useRealTimers();
    expect(useMobileUi.getState().opened).toEqual({ threadId: thread?.id, origin: 'search' });
    await within(layer()).findByRole('heading');
    await waitFor(() => {
      expect(barLabels()).toEqual(['Vrátiť do Doručenej pošty', 'Odpovedať']);
    });
    act(() => {
      tap('Späť na Hľadať');
    });

    expect(queryLayer()).toBeNull();
    expect(screen.getByRole('tab', { name: 'Hľadať', selected: true })).toBeDefined();
    expect(searchField().value).toBe('e');
    expectFound(found);
    expect(listScroller()).toBe(list);
    expect(list.scrollTop).toBe(240);
    expect(rowOf(thread)).toBe(row);
    expect(document.activeElement).toBe(row);
  });
});
