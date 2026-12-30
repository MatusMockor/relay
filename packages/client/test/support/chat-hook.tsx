import type { ChatClient } from '@relay/client';
import { ChatClientProvider } from '@relay/client/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';

export const renderChatHook = <Result,>(client: ChatClient, useWorld: () => Result) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ChatClientProvider client={client}>{children}</ChatClientProvider>
    </QueryClientProvider>
  );
  return renderHook(useWorld, { wrapper });
};
