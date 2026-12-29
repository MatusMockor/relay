import type { ChatConversationKind } from '@relay/shared';
import type { StrokeIconName } from '@relay/ui';

const ICONS: Readonly<Record<ChatConversationKind, StrokeIconName>> = {
  channel: 'hash',
  privateChannel: 'lock',
  direct: 'bubble',
  group: 'bubble',
};

export const conversationIcon = (kind: ChatConversationKind): StrokeIconName => ICONS[kind];
