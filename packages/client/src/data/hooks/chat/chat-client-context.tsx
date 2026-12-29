import { createContext, type ReactNode, useContext } from 'react';
import type { ChatClient } from '../../chat/ChatClient';

const ChatClientContext = createContext<ChatClient | null>(null);

export function ChatClientProvider({
  client,
  children,
}: {
  readonly client: ChatClient | null;
  readonly children: ReactNode;
}) {
  return <ChatClientContext.Provider value={client}>{children}</ChatClientContext.Provider>;
}

export const useChatClient = (): ChatClient | null => useContext(ChatClientContext);

export const useChatEnabled = (): boolean => useChatClient() !== null;
