import type { ChatConversationId, ChatTs } from '@relay/shared';
import { create } from 'zustand';

export interface ConversationRequest {
  readonly conversationId: ChatConversationId;
  readonly threadTs: ChatTs | null;
  readonly messageTs: ChatTs | null;
}

interface ConversationRequestStore {
  readonly request: ConversationRequest | null;
}

const useConversationRequestStore = create<ConversationRequestStore>(() => ({ request: null }));

export const requestConversation = (request: ConversationRequest | null): void => {
  useConversationRequestStore.setState({ request });
};

export const useConversationRequest = (
  conversationId: ChatConversationId,
): ConversationRequest | null =>
  useConversationRequestStore(({ request }) =>
    request?.conversationId === conversationId ? request : null,
  );
