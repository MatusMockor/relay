import type { ChatConversationId, ChatTs } from '@relay/shared';
import { create } from 'zustand';

export interface ThreadRequest {
  readonly conversationId: ChatConversationId;
  readonly threadTs: ChatTs;
}

interface ThreadRequestStore {
  readonly request: ThreadRequest | null;
}

const useThreadRequestStore = create<ThreadRequestStore>(() => ({ request: null }));

export const requestThread = (request: ThreadRequest | null): void => {
  useThreadRequestStore.setState({ request });
};

export const useThreadRequest = (conversationId: ChatConversationId): ThreadRequest | null =>
  useThreadRequestStore(({ request }) =>
    request?.conversationId === conversationId ? request : null,
  );
