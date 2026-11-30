import type { MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { ClientProvider, useRealtimeSync, useThreadList } from '@relay/client/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, assert, beforeEach, describe, expect, it } from 'vitest';

function InboxCount() {
  useRealtimeSync();
  const inbox = useThreadList({ view: 'inbox' });
  return <output>{inbox.data?.items.length}</output>;
}

describe('client provider', () => {
  let client: MailClient;
  let queryClient: QueryClient;

  beforeEach(() => {
    client = createDemoMailClient();
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  afterEach(() => {
    cleanup();
    client.dispose();
    queryClient.clear();
  });

  it('updates a cached list when the client emits a change', async () => {
    const { items } = await client.listThreads({ view: 'inbox' });
    const firstId = items[0]?.id;
    assert(firstId !== undefined, 'the demo inbox is empty');
    render(
      <QueryClientProvider client={queryClient}>
        <ClientProvider client={client}>
          <InboxCount />
        </ClientProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(String(items.length));
    });

    await act(() => client.applyThreadAction(firstId, { type: 'done' }));

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(String(items.length - 1));
    });
  });
});
