import type { ChatConversationEntry } from '@relay/client';
import { useChatCustomEmoji, useChatMembers, useShownChatEntries } from '@relay/client/react';
import { chatConversationId, type ChatCustomEmoji } from '@relay/shared';
import { useMemo } from 'react';
import { openConversation } from '../../mail/navigation';
import { conversationOptions, everyoneOptions, personOptions } from '../mentions/mention-options';
import type { MessengerValue } from './messenger-context';

const NO_EMOJI: readonly ChatCustomEmoji[] = [];

export const useMessengerValue = ({
  connection,
  conversation,
}: ChatConversationEntry): MessengerValue => {
  const members = useChatMembers(connection.id).data;
  const customEmoji = useChatCustomEmoji(connection.id).data ?? NO_EMOJI;
  const shown = useShownChatEntries();
  return useMemo(() => {
    const names = new Map(members?.map((member) => [member.id, member.displayName]));
    const openable = new Set(shown.map((entry) => entry.conversation.id));
    return {
      connection,
      conversation,
      customEmoji,
      mentionSources: {
        people: personOptions(members ?? []),
        everyone: everyoneOptions(conversation.kind),
        conversations: conversationOptions(shown, connection.id),
      },
      memberName: (memberId) => names.get(memberId) ?? null,
      openConversationOf: (externalId) => {
        const id = chatConversationId(connection.id, externalId);
        if (id === conversation.id || !openable.has(id)) {
          return null;
        }
        return () => {
          openConversation(id);
        };
      },
    };
  }, [connection, conversation, customEmoji, members, shown]);
};
