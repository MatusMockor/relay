import { act, cleanup, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  disposeLists,
  idsOf,
  listClient,
  pagedBy,
  renderPagedList,
} from '../support/list-paging-hook';
import { heldPagesOf } from '../support/list-paging-views';

const INBOX = { params: { view: 'inbox' } } as const;
const SENT = { params: { view: 'sent' } } as const;
const FAILURE = 'Spojenie zlyhalo';

describe('thread list paging when returning to a list', () => {
  afterEach(() => {
    cleanup();
    disposeLists();
  });

  it('keeps the loading and failed state of each list while another list loads', async () => {
    const inbox = heldPagesOf('inbox');
    const sent = heldPagesOf('sent');
    const { base, client, cursors } = listClient((list) => inbox.wrap(sent.wrap(pagedBy(1)(list))));
    const inboxIds = (await base.listThreads({ view: 'inbox' })).items.map(({ id }) => id);
    const sentIds = (await base.listThreads({ view: 'sent' })).items.map(({ id }) => id);
    const { result, rerender } = renderPagedList(client, INBOX);
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(inboxIds.slice(0, 1));
    });
    act(() => {
      result.current.paging.loadMore();
    });
    await waitFor(() => {
      expect(result.current.paging.loadingMore).toBe(true);
    });
    rerender(SENT);
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(sentIds.slice(0, 1));
    });
    expect(result.current.paging).toMatchObject({ loadingMore: false, failed: false });
    act(() => {
      result.current.paging.loadMore();
    });
    await waitFor(() => {
      expect(result.current.paging.loadingMore).toBe(true);
    });
    rerender(INBOX);
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(inboxIds.slice(0, 1));
    });
    expect(result.current.paging).toMatchObject({ loadingMore: true, failed: false });
    act(() => {
      inbox.fail(FAILURE);
    });
    await waitFor(() => {
      expect(result.current.paging).toMatchObject({ loadingMore: false, failed: true });
    });
    rerender(SENT);
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(sentIds.slice(0, 1));
    });
    expect(result.current.paging).toMatchObject({ loadingMore: true, failed: false });
    rerender(INBOX);
    await waitFor(() => {
      expect(result.current.paging.failed).toBe(true);
    });
    act(() => {
      result.current.paging.retry();
    });
    await waitFor(() => {
      expect(result.current.paging).toMatchObject({ loadingMore: true, failed: false });
    });
    expect(cursors()).toEqual(['1', '1', '1']);
    act(() => {
      inbox.pass();
    });
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(inboxIds.slice(0, 2));
    });
    expect(result.current.paging).toMatchObject({ loadingMore: false, failed: false });
    rerender(SENT);
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(sentIds.slice(0, 1));
    });
    expect(result.current.paging).toMatchObject({ loadingMore: true, failed: false });
    act(() => {
      sent.pass();
    });
    await waitFor(() => {
      expect(idsOf(result.current.page)).toEqual(sentIds.slice(0, 2));
    });
    expect(result.current.paging).toMatchObject({ loadingMore: false, failed: false });
  });
});
