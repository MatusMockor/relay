import type { ChatEventPublisher } from '@relay/engine';
import type { ChatEvent } from '@relay/shared/domain';
import type { EventHub } from '../events/event-hub';

export class HubChatEventPublisher implements ChatEventPublisher {
  constructor(private readonly hub: EventHub<ChatEvent>) {}

  publish(event: ChatEvent): Promise<void> {
    this.hub.publish(event);
    return Promise.resolve();
  }
}
