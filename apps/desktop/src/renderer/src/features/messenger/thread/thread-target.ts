import type { ChatConversationKind, ChatMessage, ChatTs } from '@relay/shared';

export const threadTsOf = (message: ChatMessage): ChatTs => message.threadTs ?? message.ts;

const ALSO_LABEL: Readonly<Record<ChatConversationKind, string>> = {
  channel: 'Poslať aj do kanála',
  privateChannel: 'Poslať aj do kanála',
  direct: 'Poslať aj do konverzácie',
  group: 'Poslať aj do konverzácie',
};

export const alsoInChannelLabel = (kind: ChatConversationKind): string => ALSO_LABEL[kind];
