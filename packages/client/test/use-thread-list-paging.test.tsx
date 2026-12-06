import type { ThreadListParams } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { ClientProvider, useThreadListPaging } from '@relay/client/react';
import type { ThreadPage } from '@relay/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

const FIRST: ThreadListParams = { view: 'inbox', everywhere: true, q: 'faktúra' };
const SECOND: ThreadListParams = { view: 'inbox', everywhere: true, q: 'faktúra 2026' };
const PAGE: ThreadPage = { items: [], nextCursor: '20' };

interface PagingProps {
  readonly params: ThreadListParams;
}

describe('thread list paging', () => {
  afterEach(() => {
    cleanup();
  });

  it('does not block another list that shares the cursor of a failed page', async () => {
    const calls: ThreadListParams[] = [];
    const client = createDemoMailClient({
      threadList: {
        gate: (params) => {
          if (params.cursor === undefined) {
            return undefined;
          }
          calls.push(params);
          return params.q === FIRST.q ? Promise.reject(new Error('Stránka zlyhala')) : undefined;
        },
      },
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
      <ClientProvider client={client}>
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      </ClientProvider>
    );
    const hook = renderHook((props: PagingProps) => useThreadListPaging(props.params, PAGE), {
      initialProps: { params: FIRST },
      wrapper,
    });

    act(() => {
      hook.result.current.loadMore();
    });
    await waitFor(() => {
      expect(hook.result.current.failed).toBe(true);
    });
    hook.rerender({ params: SECOND });

    expect(hook.result.current.failed).toBe(false);
    act(() => {
      hook.result.current.loadMore();
    });
    await waitFor(() => {
      expect(calls.map(({ q, cursor }) => [q, cursor])).toEqual([
        [FIRST.q, '20'],
        [SECOND.q, '20'],
      ]);
    });
    client.dispose();
  });
});
