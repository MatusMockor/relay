import type { ChatProvider, ChatProviderRegistry } from '@relay/engine';
import type { ChatProviderKind } from '@relay/shared/domain';

export class StaticChatProviderRegistry implements ChatProviderRegistry {
  private readonly providers: ReadonlyMap<ChatProviderKind, ChatProvider>;

  constructor(providers: readonly ChatProvider[]) {
    this.providers = new Map(providers.map((provider) => [provider.kind, provider]));
  }

  get(provider: ChatProviderKind): ChatProvider | null {
    return this.providers.get(provider) ?? null;
  }
}
