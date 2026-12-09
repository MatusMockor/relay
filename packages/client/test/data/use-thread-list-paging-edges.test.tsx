import { act, cleanup, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  disposeLists,
  failingUntil,
  heldNextPage,
  hold,
  idsOf,
  listClient,
  pagedBy,
  renderPagedList,
} from '../support/list-paging-hook';

const INBOX = { params: { view: 'inbox' } } as const;
const FAILURE = 'Spojenie zlyhalo';

describe('thread list paging', () => {
  afterEach(() => {
    cleanup();
    disposeLists();
  });

  it('keeps the rows and retries only the page that failed', async () => {
    const gate = { open: false };
    const { base, client, cursors } = listClient((list) =>
      failingUntil(gate, FAILURE)(pagedBy(5)(list)),
    );
    const { items } = await base.listThreads({ view: 'inbox' });
    expect(items.length).toBeGreaterThan(10);
    const ids = items.map(({ id }) => id);
    const { result } = renderPagedList(client, INBOX);
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(ids.slice(0, 5));
    });
    act(() => {
      result.current.paging.loadMore();
    });
    await waitFor(() => {
      expect(result.current.paging.failed).toBe(true);
    });
    expect(idsOf(result.current.page)).toEqual(ids.slice(0, 5));
    gate.open = true;
    act(() => {
      result.current.paging.retry();
    });
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(ids.slice(0, 10));
    });
    expect(result.current.paging.failed).toBe(false);
    expect(cursors()).toEqual(['5', '5']);
  });

  it('never starts the same page twice', async () => {
    const page = hold();
    const { base, client, cursors } = listClient((list) => heldNextPage(page)(pagedBy(5)(list)));
    const ids = (await base.listThreads({ view: 'inbox' })).items.map(({ id }) => id);
    const { result } = renderPagedList(client, INBOX);
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(ids.slice(0, 5));
    });
    act(() => {
      result.current.paging.loadMore();
    });
    await waitFor(() => {
      expect(result.current.paging.loadingMore).toBe(true);
    });
    act(() => {
      result.current.paging.loadMore();
      result.current.paging.retry();
      result.current.paging.loadMore();
    });
    expect(result.current.paging.loadingMore).toBe(true);
    page.release();
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(ids.slice(0, 10));
    });
    expect(result.current.paging.loadingMore).toBe(false);
    expect(cursors()).toEqual(['5']);
  });

  it('loads at the end of the list, but leaves a failed page to the retry', async () => {
    const gate = { open: true };
    const { base, client, cursors } = listClient((list) =>
      failingUntil(gate, FAILURE)(pagedBy(5)(list)),
    );
    const ids = (await base.listThreads({ view: 'inbox' })).items.map(({ id }) => id);
    const { result } = renderPagedList(client, INBOX);
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(ids.slice(0, 5));
    });
    act(() => {
      result.current.paging.loadMore();
    });
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(ids.slice(0, 10));
    });
    gate.open = false;
    act(() => {
      result.current.paging.loadMore();
    });
    await waitFor(() => {
      expect(result.current.paging.failed).toBe(true);
    });
    await act(async () => {
      result.current.paging.loadMore();
      await Promise.resolve();
    });
    expect(cursors()).toEqual(['5', '10']);
    gate.open = true;
    act(() => {
      result.current.paging.retry();
    });
    await waitFor(() => {
      expect(idsOf(result.current.page).length).toBeGreaterThan(10);
    });
    expect(cursors()).toEqual(['5', '10', '10']);
  });
});
