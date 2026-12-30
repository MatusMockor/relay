import type { ChatEvent } from '@relay/shared/domain';

export interface ChatEventPublisher {
  publish(event: ChatEvent): Promise<void>;
}
