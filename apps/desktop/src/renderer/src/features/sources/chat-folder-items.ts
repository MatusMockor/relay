import {
  type ChatConversationEntry,
  chatEntryMatches,
  compareThreadPositions,
  shownChatEntries,
} from '@relay/client';
import type { ChatConnection, ChatConversation } from '@relay/shared';
import type { Folder } from '../../state/folders';
import { positionOf } from '../mail/item-position';
import { conversationItem, type ConversationItem } from '../mail/list-items';

const byName = (left: ConversationItem, right: ConversationItem): number =>
  left.conversation.name.localeCompare(right.conversation.name, 'sk');

const newestFirst = (left: ConversationItem, right: ConversationItem): number => {
  const [first, second] = [positionOf(left), positionOf(right)];
  if (first === null && second === null) {
    return byName(left, right);
  }
  if (first === null) {
    return 1;
  }
  return second === null ? -1 : compareThreadPositions(first, second);
};

const entriesIn = (
  folder: Folder,
  connections: readonly ChatConnection[],
  conversations: readonly ChatConversation[],
): readonly ChatConversationEntry[] => {
  if (folder.kind === 'chatConversation') {
    return conversations
      .filter((conversation) => conversation.id === folder.conversationId)
      .flatMap((conversation) =>
        connections
          .filter((connection) => connection.id === conversation.connectionId)
          .map((connection) => ({ connection, conversation })),
      );
  }
  const shown = shownChatEntries(connections, conversations);
  if (folder.kind === 'chatWorkspace') {
    return shown.filter((entry) => entry.connection.id === folder.connectionId);
  }
  return folder.kind === 'unified'
    ? shown.filter((entry) => entry.conversation.latest !== null)
    : [];
};

export const chatFolderItems = (
  folder: Folder,
  connections: readonly ChatConnection[],
  conversations: readonly ChatConversation[],
  query: string,
): ConversationItem[] =>
  entriesIn(folder, connections, conversations)
    .filter((entry) => chatEntryMatches(entry, query))
    .map(conversationItem)
    .sort(newestFirst);
