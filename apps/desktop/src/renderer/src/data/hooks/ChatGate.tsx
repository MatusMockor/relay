import { ChatClientProvider, useChatSync } from '@relay/client/react';
import type { ReactNode } from 'react';
import { useServices } from './services-context';
import { useSourceVisible } from './use-source-visibility';

function ChatSync() {
  useChatSync();
  return null;
}

export function ChatGate({ children }: { readonly children: ReactNode }) {
  const { chat } = useServices();
  const visible = useSourceVisible('slack');
  return (
    <ChatClientProvider client={visible ? (chat ?? null) : null}>
      <ChatSync />
      {children}
    </ChatClientProvider>
  );
}
