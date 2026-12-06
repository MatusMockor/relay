import { SERVER_SEARCH_DEBOUNCE_MS } from '@relay/client/react';
import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answerWith, searchBridge } from './support/search-bridge';
import {
  advance,
  archiveHit,
  demoClient,
  disposeClients,
  localClient,
  SERVER_DELAY_MS,
  searchFor,
  threadIds,
} from './support/server-search-hook';

describe('server search request', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    disposeClients();
  });

  it('sends one request after the debounce', async () => {
    const { client, searches } = demoClient();
    const { hook } = searchFor(client, { query: 'D' });
    hook.rerender({ query: 'DP' });
    hook.rerender({ query: 'DPH' });
    await advance(SERVER_SEARCH_DEBOUNCE_MS - 1);
    expect(searches).not.toHaveBeenCalled();
    expect(hook.result.current).toEqual({ status: 'pending', key: 'DPH' });

    await advance(1);
    expect(searches.mock.calls.map(([request]) => request.q)).toEqual(['DPH']);
    await advance(SERVER_DELAY_MS);

    expect(hook.result.current.status).toBe('ok');
    expect(threadIds(hook.result.current)).toHaveLength(2);
  });

  it('never shows the answer of an older query', async () => {
    const { client, searches } = demoClient();
    const { hook, seen } = searchFor(client, { query: 'DPH' });
    await advance(SERVER_SEARCH_DEBOUNCE_MS);
    hook.rerender({ query: 'zmluva' });
    await advance(SERVER_SEARCH_DEBOUNCE_MS + SERVER_DELAY_MS * 2);

    expect(searches.mock.calls.map(([request]) => request.q)).toEqual(['DPH', 'zmluva']);
    expect(seen.some((state) => state.status === 'ok' && state.key === 'DPH')).toBe(false);
    expect(hook.result.current.status).toBe('ok');
    expect(threadIds(hook.result.current)).toHaveLength(1);
  });

  it('ignores a late answer that belongs to an older request', async () => {
    const hit = archiveHit();
    expect(hit).toBeDefined();
    if (hit === undefined) {
      return;
    }
    const stand = searchBridge((_request, earlier) => {
      const older = earlier[0];
      return older === undefined ? new Promise(() => undefined) : answerWith(older.requestId, hit);
    });
    const { hook, seen } = searchFor(localClient(stand.bridge), { query: 'DPH' });
    await advance(SERVER_SEARCH_DEBOUNCE_MS);
    hook.rerender({ query: 'zmluva' });
    await advance(SERVER_SEARCH_DEBOUNCE_MS);

    expect(stand.requests.map((request) => request.q)).toEqual(['DPH', 'zmluva']);
    expect(seen.some((state) => state.status === 'ok')).toBe(false);
    expect(hook.result.current).toEqual({ status: 'pending', key: 'zmluva' });
  });

  it('remembers an unsupported client', async () => {
    const { client, searches } = demoClient({ status: () => 'unsupported' });
    const { hook } = searchFor(client, { query: 'DPH' });
    await advance(SERVER_SEARCH_DEBOUNCE_MS + SERVER_DELAY_MS);
    expect(hook.result.current).toEqual({ status: 'unsupported', key: 'DPH', threads: [] });

    hook.rerender({ query: 'zmluva' });
    expect(hook.result.current).toEqual({ status: 'unsupported', key: 'zmluva', threads: [] });
    await advance(SERVER_SEARCH_DEBOUNCE_MS + SERVER_DELAY_MS);
    expect(searches).toHaveBeenCalledTimes(1);
  });

  it('reports failed on a rejected request and retries on demand', async () => {
    const hit = archiveHit();
    expect(hit).toBeDefined();
    if (hit === undefined) {
      return;
    }
    const stand = searchBridge((request, earlier) =>
      earlier.length === 0
        ? Promise.reject(new Error('transport closed'))
        : answerWith(request.requestId, hit),
    );
    const client = localClient(stand.bridge);
    const { hook } = searchFor(client, { query: 'DPH', retry: 0 });
    await advance(SERVER_SEARCH_DEBOUNCE_MS);
    expect(hook.result.current).toEqual({ status: 'failed', key: 'DPH' });

    hook.rerender({ query: 'DPH', retry: 1 });
    expect(hook.result.current).toEqual({ status: 'pending', key: 'DPH' });
    await advance(SERVER_SEARCH_DEBOUNCE_MS);

    expect(stand.requests.map((request) => request.q)).toEqual(['DPH', 'DPH']);
    expect(hook.result.current.status).toBe('ok');
    expect(threadIds(hook.result.current)).toEqual([hit.thread.id]);
  });

  it('reports offline without a request when not online', async () => {
    const { client, searches } = demoClient();
    const { hook, built } = searchFor(client, { query: 'DPH', online: false });
    expect(hook.result.current).toEqual({ status: 'offline', key: 'DPH', threads: [] });
    await advance(SERVER_SEARCH_DEBOUNCE_MS + SERVER_DELAY_MS);

    expect(searches).not.toHaveBeenCalled();
    expect(built).toEqual([]);
  });

  it('sends nothing while not enabled', async () => {
    const { client, searches } = demoClient();
    const { hook, built } = searchFor(client, { query: 'DPH', enabled: false });
    expect(hook.result.current).toEqual({ status: 'idle' });
    await advance(SERVER_SEARCH_DEBOUNCE_MS + SERVER_DELAY_MS);

    expect(searches).not.toHaveBeenCalled();
    expect(built).toEqual([]);
  });
});
