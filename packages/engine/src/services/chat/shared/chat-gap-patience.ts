import type { ChatConversationId } from '@relay/shared/domain';

export const CHAT_GAP_RETRIES = 3;

export class ChatGapPatience {
  private readonly retries = new Map<ChatConversationId, number>();

  holds(id: ChatConversationId, incomplete: boolean): boolean {
    const used = this.retries.get(id) ?? 0;
    if (!incomplete || used >= CHAT_GAP_RETRIES) {
      this.retries.delete(id);
      return false;
    }
    this.retries.set(id, used + 1);
    return true;
  }
}
