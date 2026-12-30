import type {
  ChatConnection,
  ChatConversation,
  ChatConversationKind,
  ChatCustomEmoji,
} from '@relay/shared';
import { createContext, useContext } from 'react';
import type { MentionSources } from '../mentions/mention-options';

export interface MessengerValue {
  readonly connection: ChatConnection;
  readonly conversation: ChatConversation;
  readonly customEmoji: readonly ChatCustomEmoji[];
  readonly mentionSources: MentionSources;
  readonly memberName: (memberId: string) => string | null;
  readonly conversationKindOf: (externalId: string) => ChatConversationKind | null;
  readonly openConversationOf: (externalId: string) => (() => void) | null;
}

export const MessengerContext = createContext<MessengerValue | null>(null);

export const useMessenger = (): MessengerValue => {
  const value = useContext(MessengerContext);
  if (value === null) {
    throw new Error('MessengerContext chýba');
  }
  return value;
};
