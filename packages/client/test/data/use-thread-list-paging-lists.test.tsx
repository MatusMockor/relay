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
const SENT = { params: { view: 'sent' } } as const;
const FAILURE = 'Spojenie zlyhalo';

describe('thread list paging across lists', () => {
  afterEach(() => {
    cleanup();
    disposeLists();
  });

  it('does not carry a failed page over to another list', async () => {
    const gate = { open: false };
    const { base, client, cursors } = listClient((list) =>
      failingUntil(gate, FAILURE)(pagedBy(1)(list)),
    );
    const sent = (await base.listThreads({ view: 'sent' })).items.map(({ id }) => id);
    expect(sent.length).toBeGreaterThan(1);
    const { result, rerender } = renderPagedList(client, INBOX);
    await waitFor(() => {
      expect(idsOf(result.current.page)).toHaveLength(1);
    });
    act(() => {
      result.current.paging.loadMore();
    });
    await waitFor(() => {
      expect(result.current.paging.failed).toBe(true);
    });
    rerender(SENT);
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(sent.slice(0, 1));
    });
    expect(result.current.paging).toMatchObject({
      failed: false,
      hasMore: true,
      loadingMore: false,
    });
    act(() => {
      result.current.paging.loadMore();
    });
    await waitFor(() => {
      expect(result.current.paging.failed).toBe(true);
    });
    expect(cursors()).toEqual(['1', '1']);
  });

  it('loads a page of another list while a page of the first list is loading', async () => {
    const page = hold();
    const { base, client, cursors } = listClient((list) => heldNextPage(page)(pagedBy(1)(list)));
    const sent = (await base.listThreads({ view: 'sent' })).items.map(({ id }) => id);
    const { result, rerender } = renderPagedList(client, INBOX);
    await waitFor(() => {
      expect(idsOf(result.current.page)).toHaveLength(1);
    });
    act(() => {
      result.current.paging.loadMore();
    });
    await waitFor(() => {
      expect(result.current.paging.loadingMore).toBe(true);
    });
    rerender(SENT);
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(sent.slice(0, 1));
    });
    expect(result.current.paging).toMatchObject({ hasMore: true, loadingMore: false });
    act(() => {
      result.current.paging.loadMore();
    });
    await waitFor(() => {
      expect(result.current.paging.loadingMore).toBe(true);
    });
    expect(cursors()).toEqual(['1', '1']);
    page.release();
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(sent.slice(0, 2));
    });
  });

  it('starts a page once when it is asked for twice before a render', async () => {
    const page = hold();
    const { base, client, cursors } = listClient((list) => heldNextPage(page)(pagedBy(5)(list)));
    const ids = (await base.listThreads({ view: 'inbox' })).items.map(({ id }) => id);
    const { result } = renderPagedList(client, INBOX);
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(ids.slice(0, 5));
    });
    act(() => {
      result.current.paging.loadMore();
      result.current.paging.loadMore();
    });
    await waitFor(() => {
      expect(result.current.paging.loadingMore).toBe(true);
    });
    page.release();
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(ids.slice(0, 10));
    });
    expect(cursors()).toEqual(['5']);
  });
});
