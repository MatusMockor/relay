import type { MailClient } from '@relay/client';
import {
  buildDemoState,
  createDemoMailClient,
  type DemoServerSearchOptions,
} from '@relay/client/demo';
import { createLocalMailClient } from '@relay/client/local';
import {
  ClientProvider,
  SERVER_SEARCH_DEBOUNCE_MS,
  type ServerSearchState,
  useServerSearchRequest,
} from '@relay/client/react';
import type { ServerSearchHit, ServerSearchRequest } from '@relay/shared';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flakySearchBridge } from './support/flaky-search-bridge';

const DELAY_MS = 100;

interface Props {
  readonly query: string;
  readonly enabled?: boolean;
  readonly online?: boolean;
  readonly retry?: number;
}

const clients: MailClient[] = [];

const demoClient = (serverSearch: DemoServerSearchOptions = {}) => {
  const client = createDemoMailClient({ serverSearch: { delayMs: DELAY_MS, ...serverSearch } });
  clients.push(client);
  return { client, searches: vi.spyOn(client, 'searchServer') };
};

const searchFor = (client: MailClient, initial: Props) => {
  const built: string[] = [];
  const seen: ServerSearchState[] = [];
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <ClientProvider client={client}>{children}</ClientProvider>
  );
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const hook = renderHook(
    (props: Props) => {
      const state = useServerSearchRequest({
        key: props.query,
        enabled: props.enabled ?? true,
        online: props.online ?? true,
        request: (requestId): ServerSearchRequest => {
          built.push(requestId);
          return { requestId, q: props.query };
        },
        debounceMs: SERVER_SEARCH_DEBOUNCE_MS,
        retry: props.retry ?? 0,
      });
      seen.push(state);
      return state;
    },
    { initialProps: initial, wrapper },
  );
  return { hook, built, seen };
};

const advance = async (ms: number): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

const threadIds = (state: ServerSearchState): readonly string[] =>
  'threads' in state ? state.threads.map((thread) => thread.id) : [];

const archiveHit = (): ServerSearchHit | undefined => {
  const record = [...buildDemoState(new Date()).archive.values()][0];
  const message = record?.messages.at(-1);
  if (record === undefined || message === undefined) {
    return undefined;
  }
  return { thread: record.summary, messageId: message.id, date: message.date };
};

describe('server search request', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    clients.splice(0).forEach((client) => {
      client.dispose();
    });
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
    await advance(DELAY_MS);

    expect(hook.result.current.status).toBe('ok');
    expect(threadIds(hook.result.current)).toHaveLength(2);
  });

  it('never shows the answer of an older query', async () => {
    const { client, searches } = demoClient();
    const { hook, seen } = searchFor(client, { query: 'DPH' });
    await advance(SERVER_SEARCH_DEBOUNCE_MS);
    hook.rerender({ query: 'zmluva' });
    await advance(SERVER_SEARCH_DEBOUNCE_MS + DELAY_MS * 2);

    expect(searches.mock.calls.map(([request]) => request.q)).toEqual(['DPH', 'zmluva']);
    expect(seen.some((state) => state.status === 'ok' && state.key === 'DPH')).toBe(false);
    expect(hook.result.current.status).toBe('ok');
    expect(threadIds(hook.result.current)).toHaveLength(1);
  });

  it('remembers an unsupported client', async () => {
    const { client, searches } = demoClient({ status: () => 'unsupported' });
    const { hook } = searchFor(client, { query: 'DPH' });
    await advance(SERVER_SEARCH_DEBOUNCE_MS + DELAY_MS);
    expect(hook.result.current).toEqual({ status: 'unsupported', key: 'DPH', threads: [] });

    hook.rerender({ query: 'zmluva' });
    expect(hook.result.current).toEqual({ status: 'unsupported', key: 'zmluva', threads: [] });
    await advance(SERVER_SEARCH_DEBOUNCE_MS + DELAY_MS);
    expect(searches).toHaveBeenCalledTimes(1);
  });

  it('reports failed on a rejected request and retries on demand', async () => {
    const hit = archiveHit();
    expect(hit).toBeDefined();
    if (hit === undefined) {
      return;
    }
    const stand = flakySearchBridge(hit);
    const client = createLocalMailClient(stand.bridge);
    clients.push(client);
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
    await advance(SERVER_SEARCH_DEBOUNCE_MS + DELAY_MS);

    expect(searches).not.toHaveBeenCalled();
    expect(built).toEqual([]);
  });

  it('sends nothing while not enabled', async () => {
    const { client, searches } = demoClient();
    const { hook, built } = searchFor(client, { query: 'DPH', enabled: false });
    expect(hook.result.current).toEqual({ status: 'idle' });
    await advance(SERVER_SEARCH_DEBOUNCE_MS + DELAY_MS);

    expect(searches).not.toHaveBeenCalled();
    expect(built).toEqual([]);
  });
});
