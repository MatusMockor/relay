import type { ChatProviderKind } from '@relay/shared/domain';
import type { ChatProvider } from './chat-provider';

export interface ChatProviderRegistry {
  get(provider: ChatProviderKind): ChatProvider | null;
}
