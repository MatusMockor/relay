import { ChatClientProvider, useChatSync } from '@relay/client/react';
import type { ReactNode } from 'react';
import { useServices } from './services-context';
import { useDeviceFeatures } from './use-device-features';

function ChatSync() {
  useChatSync();
  return null;
}

export function ChatGate({ children }: { readonly children: ReactNode }) {
  const { chat } = useServices();
  const features = useDeviceFeatures();
  return (
    <ChatClientProvider client={features.chat ? (chat ?? null) : null}>
      <ChatSync />
      {children}
    </ChatClientProvider>
  );
}
