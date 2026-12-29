import type { ThreadPosition } from '@relay/client';
import type { ListItem } from './list-items';

export const positionOf = (item: ListItem): ThreadPosition | null => {
  if (item.kind === 'thread') {
    return item.thread;
  }
  if (item.kind !== 'conversation' || item.conversation.latest === null) {
    return null;
  }
  return { id: item.key, lastMessageAt: item.conversation.latest.sentAt };
};
