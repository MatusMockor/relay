import type { Clock } from '../clock';
import type { Logger } from '../logger';
import type { ChatEventPublisher } from './chat-event-publisher';
import type { ChatProviderRegistry } from './chat-provider-registry';
import type { ChatRepositories } from './chat-repositories';
import type { ChatSecretStore } from './chat-secret-store';

export interface ChatDeps {
  readonly repositories: ChatRepositories;
  readonly providers: ChatProviderRegistry;
  readonly secrets: ChatSecretStore;
  readonly events: ChatEventPublisher;
  readonly clock: Clock;
  readonly logger: Logger;
}
