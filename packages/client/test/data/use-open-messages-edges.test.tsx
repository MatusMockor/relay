import type { MailClient } from '@relay/client';
import { createDemoMailClient, demoIds } from '@relay/client/demo';
import { ClientProvider, queryKeys, useOpenMessages, useThreadDetail } from '@relay/client/react';
import type { Message, ThreadId } from '@relay/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

const RELEASE = demoIds.thread('z-release');
const NO_MESSAGES: readonly Message[] = [];
const clients: MailClient[] = [];

const useShownThread = (threadId: ThreadId) => {
  const messages = useThreadDetail(threadId).data?.messages ?? NO_MESSAGES;
  const open = useOpenMessages(messages);
  return { messages, open };
};

const renderThread = (client: MailClient) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ClientProvider client={client}>{children}</ClientProvider>
    </QueryClientProvider>
  );
  return { queryClient, hook: renderHook(() => useShownThread(RELEASE), { wrapper }) };
};

describe('open messages', () => {
  afterEach(() => {
    cleanup();
    clients.splice(0).forEach((client) => {
      client.dispose();
    });
  });

  it('opens a new last message and keeps the one being read open', async () => {
    const base = createDemoMailClient();
    clients.push(base);
    const added = { id: demoIds.message('new'), textBody: 'Úplne nová správa' };
    const state = { extra: false };
    const client: MailClient = {
      ...base,
      getThread: async (id) => {
        const loaded = await base.getThread(id);
        const extra = state.extra
          ? loaded.messages.map((message) => ({ ...message, ...added }))
          : [];
        return { ...loaded, messages: [...loaded.messages, ...extra] };
      },
    };
    const { queryClient, hook } = renderThread(client);
    await waitFor(() => {
      expect(hook.result.current.messages).toHaveLength(1);
    });
    const readIds = hook.result.current.messages.map(({ id }) => id);
    expect(readIds.map((id) => hook.result.current.open.isOpen(id))).toEqual([true]);
    state.extra = true;
    await act(() => queryClient.invalidateQueries({ queryKey: queryKeys.threadDetails() }));
    await waitFor(() => {
      expect(hook.result.current.messages.map(({ textBody }) => textBody).at(-1)).toBe(
        'Úplne nová správa',
      );
    });
    expect(hook.result.current.messages.map(({ id }) => id)).toEqual([...readIds, added.id]);
    expect(hook.result.current.open.isOpen(added.id)).toBe(true);
    expect(
      hook.result.current.messages
        .slice(0, -1)
        .map(({ id }) => hook.result.current.open.isOpen(id)),
    ).toEqual([true]);
  });
});
