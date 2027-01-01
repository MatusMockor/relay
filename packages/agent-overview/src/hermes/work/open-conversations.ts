import { agentWorkKeyOf, type HermesWorkRef } from '@relay/shared/domain';
import type { ConversationWatch } from './conversation-watch';

export class OpenConversations {
  private readonly watches = new Map<string, Set<ConversationWatch>>();

  async keep(ref: HermesWorkRef, watch: ConversationWatch): Promise<void> {
    const key = agentWorkKeyOf(ref);
    const watches = this.watches.get(key) ?? new Set();
    this.watches.set(key, watches.add(watch));
    try {
      await watch.run();
    } finally {
      watches.delete(watch);
      if (watches.size === 0) {
        this.watches.delete(key);
      }
    }
  }

  of(ref: HermesWorkRef): ConversationWatch[] {
    return [...(this.watches.get(agentWorkKeyOf(ref)) ?? [])];
  }
}
